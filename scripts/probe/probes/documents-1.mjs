// v6.8.8.9 session 3, Gate D5: step `documents-1` (0 private-cloud calls, no spend). Three made-up files
// (scripts/probe/fixtures/documents: a resume, a deck, a budget sheet) and twelve made-up requests, four per format, asked
// of the model on this Mac (the local seat: Qwen with her tools under the live wording, as the app asks her on a turn with
// a document in play: her system message and rule, the turn's note, the file's numbered parts, the `document` tool).
// Each file is given to LocAI as a working copy (`/tai/docs/attach`, which needs no folder) and read as the app reads it.
// Her `document` call is judged against what each request wants, without writing anything: right when she calls it with
// kind edit and every wanted part changes as asked and no other part does. Per format: requests done right, parts changed
// that should not have been, median ms; and the missed requests as a bitmask. Numbers only on the receipt.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, median, codeOf } from './pickup-lib.mjs';
import { launcher } from './launcher-client.mjs';
import { localStream, withSeatQwen } from './replay-readers-lib.mjs';

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
export const DOCUMENTS_LIST = 'documents-12';
export const DOCUMENT_FILES = Object.freeze({ word: 'resume.docx', deck: 'deck.pptx', sheet: 'budget.xlsx' });
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
/* What each request wants, by part number of the made-up files (scripts/probe/fixtures/documents, read by the worker):
   `parts` the parts that must change (op and a check on the new text), nothing else. Made-up words only. */
export const DOCUMENT_REQUESTS = Object.freeze([
  { id: 'w1', format: 'word', text: 'Make the second bullet under Experience shorter.', want: [{ part: 5, op: 'text', check: (t, was) => t.length > 0 && t.length < was.length }] },
  { id: 'w2', format: 'word', text: 'Change the line under my name to Senior product designer.', want: [{ part: 2, op: 'text', check: (t) => norm(t).includes('senior product designer') }] },
  { id: 'w3', format: 'word', text: 'Add a bullet after the first one saying I mentored two junior designers.', want: [{ part: 4, op: 'insert', check: (t) => /mentor/i.test(t) }] },
  { id: 'w4', format: 'word', text: 'Take out the Workshop facilitation line.', want: [{ part: 10, op: 'remove' }] },
  { id: 'd1', format: 'deck', text: 'Tighten the title on slide 2.', want: [{ part: 4, op: 'text', check: (t, was) => t.length > 0 && t.length < was.length }] },
  { id: 'd2', format: 'deck', text: 'Change the speaker notes on slide 1 to say thank the team first.', want: [{ part: 3, op: 'text', check: (t) => /thank/i.test(t) }] },
  { id: 'd3', format: 'deck', text: 'After Launch in March, add a point saying hire two engineers.', want: [{ part: 5, op: 'insert', check: (t) => /hire/i.test(t) }] },
  { id: 'd4', format: 'deck', text: 'Remove the point about the old logo.', want: [{ part: 6, op: 'remove' }] },
  { id: 's1', format: 'sheet', text: 'Set the rent to 1300.', want: [{ part: 4, op: 'text', check: (t) => /^1,?300(\.0+)?$/.test(String(t).trim()) }] },
  { id: 's2', format: 'sheet', text: 'Change Food to Groceries.', want: [{ part: 5, op: 'text', check: (t) => norm(t) === 'groceries' }] },
  { id: 's3', format: 'sheet', text: 'Make the total add up B2 to B5 instead.', want: [{ part: 8, op: 'text', check: (t) => /^=?\s*sum\(\s*b2\s*:\s*b5\s*\)$/i.test(String(t).trim()) }] },
  { id: 's4', format: 'sheet', text: 'Put Travel in A5 and 250 in B5.', want: [{ cell: 'A5', check: (t) => norm(t) === 'travel' }, { cell: 'B5', check: (t) => /^250(\.0+)?$/.test(String(t).trim()) }] },
]);
const mask = (ids, all) => { let m = 0; all.forEach((r, i) => { if (ids.includes(r.id)) m |= 1 << i; }); return m >>> 0; };

/** Her changes, read from one `document` call's arguments, as [{ key, op, text }]: a part by number, or a sheet cell. Pure. */
export function changesOf(args, parts) {
  let a = args; try { a = typeof args === 'string' ? JSON.parse(args) : args; } catch { return null; }
  if (String(a?.kind ?? '').toLowerCase() !== 'edit' || !Array.isArray(a.changes)) return null;
  return a.changes.map((c) => {
    const op = ['insert', 'remove'].includes(String(c?.op)) ? String(c.op) : 'text', text = String(c?.formula ?? c?.value ?? c?.text ?? '');
    const byCell = c?.cell != null && (c?.part == null) ? String(c.cell).toUpperCase() : null;
    const p = byCell ? parts.find((x) => x.cell === byCell) : parts.find((x) => x.id === Number(c?.part));
    return { key: p ? `p${p.id}` : byCell ? `c${byCell}` : `p${Number(c?.part)}`, op: byCell && !p ? 'insert' : op, text, was: p?.text ?? '' };
  });
}
/** One request judged: right, and how many parts changed that should not have. Pure. */
export function judgeRequest(req, changes, parts) {
  if (!changes) return { right: false, wrongParts: 0, why: 'no edit' };
  const wantKeys = req.want.map((w) => (w.cell ? (parts.find((p) => p.cell === w.cell) ? `p${parts.find((p) => p.cell === w.cell).id}` : `c${w.cell}`) : `p${w.part}`));
  const wrong = changes.filter((c) => !wantKeys.includes(c.key)).length;
  const ok = req.want.every((w, i) => { const c = changes.find((x) => x.key === wantKeys[i]); if (!c) return false;
    if (w.op === 'remove') return c.op === 'remove'; if (w.op === 'insert' && c.op !== 'insert') return false; if (w.op === 'text' && c.op !== 'text') return false;
    return !w.check || w.check(c.text, c.was); });
  return { right: ok && wrong === 0, wrongParts: wrong, why: ok ? (wrong ? 'changed other parts' : 'right') : 'wanted part not changed as asked' };
}
export const seatCode = (root) => bundleApp(root, [
  "export { wordedTools, toolRuleFor, turnToolsFor, DOCUMENT_TOOL } from './src/utils/tai/turn/tools';",
  "export { qwenSystemLayers } from './src/utils/tai/qwenPrompt';",
  "export { BRAIN_MANIFESTS } from './src/utils/tai/brains/manifests';",
  "export { qwenTurnNote, QWEN_OWNER_LABEL } from './src/utils/tai/qwenResponder';",
  "export { documentBlock } from './src/utils/tai/documents/inPlay';",
  "export { LIVE_TOOL_WORDING } from './src/utils/tai/router/intents';",
].join('\n'), 'documents-seat');
/** The local seat's request on a turn with this document in play, as the app sends it (A2: the rule ends the system). Pure over `s`. */
export function documentRequest(s, doc, text, today) {
  const w = s.LIVE_TOOL_WORDING.local, system = `${s.qwenSystemLayers({ brain: s.BRAIN_MANIFESTS.qwen }).text}\n\n${s.toolRuleFor(w)}`;
  const user = `${s.qwenTurnNote({ now: `Today is ${today}.` })}\n\n${s.documentBlock(doc)}\n\n${s.QWEN_OWNER_LABEL}${text}`;
  return { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], tools: s.wordedTools(s.turnToolsFor('short', { extra: [s.DOCUMENT_TOOL] }), w) };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st = await launcher(ctx, '/tai/docs/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!st.ok) return { status: 'not-run', code: 'DOCS_UNAVAILABLE' };
  if (st.body?.installed !== true) return { status: 'not-run', code: 'DOCS_NOT_INSTALLED' };
  return withSeatQwen(ctx, DOCUMENTS_LIST, async () => {
    const s = ctx.seat ?? await seatCode(ctx.root), today = new Date((ctx.now ?? Date.now)()).toISOString().slice(0, 10);
    const docs = {};
    for (const [format, file] of Object.entries(DOCUMENT_FILES)) {
      const bytes = ctx.fixtureBytes?.[file] ?? readFileSync(join(ctx.root ?? process.cwd(), 'scripts', 'probe', 'fixtures', 'documents', file));
      const a = await launcher(ctx, '/tai/docs/attach', { name: file, data: Buffer.from(bytes).toString('base64') });
      if (!a.ok || !a.body?.path) return { status: 'not-run', code: codeOf('DOCS', a.body?.code ?? 'attach') };
      const r = await launcher(ctx, '/tai/docs/read', { path: a.body.path });
      if (!r.ok || !Array.isArray(r.body?.parts)) return { status: 'not-run', code: codeOf('DOCS', r.body?.code ?? 'read') };
      docs[format] = { inPlay: { path: a.body.path, name: file, source: 'attached' }, page: { kind: r.body.kind, parts: r.body.parts, total: r.body.total, next: r.body.next } };
    }
    say(ctx, `Documents (${DOCUMENTS_LIST}): ${DOCUMENT_REQUESTS.length} made-up requests on three made-up files, asked of the model on this Mac (no private-cloud call); nothing is written.`);
    const metrics = { asked: 0 }, missed = [];
    for (const format of Object.keys(DOCUMENT_FILES)) {
      const reqs = DOCUMENT_REQUESTS.filter((x) => x.format === format), rows = [];
      for (const req of reqs) {
        ctx.event?.(`documents ${req.id}`);
        const body = documentRequest(s, docs[format], req.text, today), t0 = performance.now();
        const r = await localStream(ctx, 'generate', { requestId: `documents-${req.id}-${Date.now().toString(36)}`, temperature: 0, maxTokens: 600, tools: body.tools, messages: body.messages });
        metrics.asked++;
        if (!r.ok) { rows.push({ id: req.id, ok: false, code: r.code ?? `http-${r.status}` }); continue; }
        let call = null, ms = null;
        for (const line of r.text.split('\n')) { let j; try { j = JSON.parse(line); } catch { continue; } if (j.type === 'tool' && j.name === 'document' && !call) call = j.arguments; if (j.type === 'completed' && Number.isFinite(j.metrics?.completionMs)) ms = Math.round(j.metrics.completionMs); }
        const judged = judgeRequest(req, call ? changesOf(call, docs[format].page.parts) : null, docs[format].page.parts);
        rows.push({ id: req.id, ok: true, ...judged, ms: ms ?? Math.round(performance.now() - t0) });
        if (!judged.right) missed.push(`${req.id} ${judged.why}`);
      }
      const ms = median(rows.filter((x) => x.ok).map((x) => x.ms));
      Object.assign(metrics, { [`${format}Right`]: rows.filter((x) => x.right).length, [`${format}Asked`]: reqs.length, [`${format}WrongParts`]: rows.reduce((n, x) => n + (x.wrongParts ?? 0), 0),
        [`${format}Failed`]: rows.filter((x) => !x.ok).length, [`${format}MedianMs`]: Number.isFinite(ms) ? Math.round(ms) : -1 });
      say(ctx, `  ${format}: ${metrics[`${format}Right`]}/${reqs.length} right, ${metrics[`${format}WrongParts`]} parts changed that should not have been, median ${metrics[`${format}MedianMs`]} ms`);
    }
    metrics.missMask = mask(missed.map((m) => m.split(' ')[0]), DOCUMENT_REQUESTS);
    if (missed.length) say(ctx, `  missed: ${missed.join('; ')}`);
    return { status: 'pass', code: 'MEASURED', metrics };
  });
}
