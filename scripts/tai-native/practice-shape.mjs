// ── scripts/tai-native/practice-shape.mjs (v6.8.8.6 session 6, H7) — a real site's shape, practised on this Mac ──
//
// A site's playbook is learned from the run Ty watched (tai-standing/booking.mjs): its pages and, on each, the controls
// taken, by role and label, with the name of the value each took (never the value). In sleep she practises it on the
// practice site's copy of that shape: one made-up page per page of the playbook, its controls labelled as the playbook
// says, among decoys (another button and a link of the same roles), on the loopback practice server. The real site is
// never visited in sleep. A commit step is found and checked as commit, never pressed: the copy then moves on to the
// next page itself. Made-up values only (MADE_UP). Pure page writers apart from the practice run.
import { classifyStep } from './commit-rules.mjs';
import { playbookControl } from './site-step.mjs';

/** Made-up values the copy is filled with (never Ty's). */
export const MADE_UP = Object.freeze({ 'in-date': '2026-12-15', 'out-date': '2026-12-17', 'in-time': '6:00 AM', 'out-time': '9:30 PM', lot: 'Central', plate: 'DEMO-123', name: 'Test Person', email: 'test@example.com', phone: '555-0100' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The playbook's pages, in the order its steps first reach them. Pure. */
export function shapePages(playbook) {
  const order = [], by = new Map();
  for (const s of playbook?.steps ?? []) { if (!by.has(s.page)) { by.set(s.page, []); order.push(s.page); } by.get(s.page).push(s); }
  return order.map((p) => by.get(p));
}
/** Page `i` of the copy, its steps' controls among decoys. `next` is the address of the page after it. Pure. */
export function shapePage(playbook, i, next) {
  const pages = shapePages(playbook), steps = pages[i];
  if (!steps) return null;
  const rows = steps.map((s, n) => {
    if (s.action === 'fill') return `<p><label for="s${n}">${esc(s.label)}</label> <input id="s${n}" type="text" name="s${n}" autocomplete="off"></p>`;
    const tag = s.role === 'link' ? `<a href="${esc(next)}">${esc(s.label)}</a>` : `<button type="submit">${esc(s.label)}</button>`;
    const form = s.role === 'link' ? tag : `<form method="${s.tier === 'commit' ? 'post' : 'get'}" action="${esc(next)}">${tag}</form>`;
    // A lot's button sits in its row, named by the made-up lot, beside a decoy row; other rows carry the step's own context.
    if (s.key === 'lot') return `<ul><li><strong>Economy</strong>${form}</li><li><strong>${esc(MADE_UP.lot)}</strong>${form}</li></ul>`;
    return s.context ? `<ul><li><strong>${esc(s.context)}</strong>${form}</li></ul>` : form;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Practice copy · page ${i + 1}</title></head><body><main><p role="note">Practice only. A made-up copy of a site's shape on this Mac; nothing is booked or charged.</p><h1>Page ${i + 1}</h1>${rows}<p><a href="#help">Help</a> <button type="button">Other</button></p></main></body></html>`;
}

/**
 * One practice run of a site's playbook on its copy. `b` is { call, shapeStart(playbook) → url of page 1 and the address
 * of page n } (a LocAI Browser on loopback with the practice server). Returns { passed, steps, found, why }.
 */
export async function practiceShape({ b, playbook }) {
  const pages = shapePages(playbook), out = { passed: false, steps: 0, found: 0, commitChecked: 0, why: null };
  if (!pages.length) return { ...out, why: 'no-steps' };
  const urls = b.shapeStart(playbook);
  const values = { lot: MADE_UP.lot };
  for (let i = 0; i < pages.length; i++) {
    const went = await b.call(i === 0 ? 'open' : 'navigate', { url: urls.page(i), taskId: 'practice-shape' });
    if (!went.ok) return { ...out, why: `open-${went.code ?? 'failed'}` };
    for (const s of pages[i]) {
      // A page changes as it is filled, so each step looks again first, as the driver does.
      const ob = await b.call('observe', {});
      if (!ob.ok) return { ...out, why: 'observe-failed' };
      out.steps++;
      const c = playbookControl(s, ob.result.elements, values);
      if (!c) return { ...out, why: `not-found:${i + 1}:${s.role}` };
      out.found++;
      if (s.action === 'fill') { const a = await b.call('act', { observationId: ob.result.observationId, ref: c.ref, kind: 'type', value: MADE_UP[s.key] ?? 'x', expectedOrigin: new URL(urls.page(i)).origin, taskId: 'practice-shape', telegraphMs: 0, tier: 'interact' }); if (!a.ok) return { ...out, why: `fill-${a.code ?? 'failed'}` }; }
      else if (s.tier === 'commit' && classifyStep(c, 'press').tier !== 'commit') return { ...out, why: 'commit-step-not-commit' };
      else if (s.tier === 'commit') out.commitChecked++;
    }
  }
  return { ...out, passed: true };
}
