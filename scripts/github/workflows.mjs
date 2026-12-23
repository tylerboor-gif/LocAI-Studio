// ── github/workflows.mjs (v6.8.8.12 session 2B, Gate B) — what this Mac's own workflow files say about themselves ──
// Test Bench › GitHub Actions offers a workflow by its title, with the inputs it declares. Both are READ from
// .github/workflows/*.yml of this checkout: the file's `name` and the `on:` block, and nothing else of it. The reader knows only
// the plain YAML those two need (nested keys, quoted or bare text, a list, a folded text); it runs nothing, follows no anchor or
// tag, and a file it cannot read is listed by its file name, as one that cannot be started from here.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const WORKFLOW_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.ya?ml$/;
const MAX_BYTES = 512 * 1024, MAX_INPUTS = 25;
const TYPES = new Set(['string', 'choice', 'boolean', 'number', 'environment']);

/** A scalar as written: quotes taken off, a trailing comment dropped. */
function scalar(raw) {
  const t = raw.trim();
  const quoted = /^"((?:[^"\\]|\\.)*)"|^'((?:[^']|'')*)'/.exec(t);
  if (quoted) return quoted[1] !== undefined ? quoted[1].replace(/\\(["\\])/g, '$1').replace(/\\n/g, ' ') : quoted[2].replace(/''/g, "'");
  return t.replace(/\s+#.*$/, '').trim();
}
const listOf = (t) => /^\[(.*)\]$/.exec(t.trim())?.[1].split(',').map(scalar).filter(Boolean) ?? null;

/** The lines under one key as a tree: `{ key: text | [items] | { … } }`. `lines` are `{ indent, text }`, comments already gone. */
function block(lines, from, indent) {
  const out = {}; let i = from;
  while (i < lines.length && lines[i].indent >= indent) {
    const { indent: at, text } = lines[i];
    if (at > indent) { i++; continue; }
    const m = /^("[^"]+"|'[^']+'|[A-Za-z0-9_][A-Za-z0-9_.-]*)\s*:(?:\s+(.*))?$/.exec(text);
    if (!m) { i++; continue; }
    const key = scalar(m[1]), value = (m[2] ?? '').replace(/^#.*$/, '').trim(); i++;
    if (/^[>|][+-]?\d*\s*(?:#.*)?$/.test(value)) { const parts = []; while (i < lines.length && lines[i].indent > at) parts.push(lines[i++].text); out[key] = parts.join(' '); continue; }
    if (value) { out[key] = listOf(value) ?? scalar(value); continue; }
    if (i < lines.length && /^-(?:\s|$)/.test(lines[i].text) && lines[i].indent >= at) { const items = [], deep = lines[i].indent; while (i < lines.length && lines[i].indent === deep && /^-(?:\s|$)/.test(lines[i].text)) items.push(scalar(lines[i++].text.slice(1))); out[key] = items; continue; }
    if (i < lines.length && lines[i].indent > at) { const sub = block(lines, i, lines[i].indent); out[key] = sub.value; i = sub.next; continue; }
    out[key] = '';
  }
  return { value: out, next: i };
}

/* v6.8.8.12 s3 (0.3; Ty 12-23): a workflow that publishes or archives a release is never started from LocAI. Known by its file name
   (the historical archives, one of which publishes from a script), or by what its text does to a release: GitHub's own
   command in any form that writes one, or an action made for it. Comments count too: refusing one too many is the safe side. */
export const BLOCKED_REASON = 'Publishes or archives releases — run on GitHub only.';
const BLOCKED_FILE = /^historical-archive.*\.ya?ml$/i;
const RELEASE_WRITE = /\bgh\s+release\s+(?:create|edit|upload|delete|delete-asset)\b|action-gh-release|create-release|upload-release-asset|\bgh\s+api\b[^\n]*\/releases\b/i;
export const publishesRelease = (text, file) => BLOCKED_FILE.test(String(file ?? '')) || RELEASE_WRITE.test(String(text ?? '').replace(/\\\r?\n\s*/g, ' '));

/** One workflow file's title, whether it can be started by hand, and the inputs it asks for then. Pure. */
export function parseWorkflow(text, file) {
  const lines = String(text ?? '').split(/\r?\n/).filter(l => l.trim() && !/^\s*#/.test(l) && !/^\t/.test(l)).map(l => ({ indent: l.length - l.trimStart().length, text: l.trim() }));
  const top = lines.flatMap((l, i) => (l.indent === 0 ? [i] : [])), at = (key) => top.find(i => new RegExp(`^(?:${key}|"${key}"|'${key}')\\s*:`).test(lines[i].text));
  const named = at('name'), on = at('on');
  const title = named === undefined ? '' : scalar(lines[named].text.replace(/^[^:]+:/, '')).slice(0, 200);
  let dispatch = false, declared = {};
  if (on !== undefined) {
    const end = top.find(i => i > on) ?? lines.length, tree = block(lines.slice(on, end), 0, 0).value, events = Object.values(tree)[0];
    if (typeof events === 'string') dispatch = events === 'workflow_dispatch';
    else if (Array.isArray(events)) dispatch = events.includes('workflow_dispatch');
    else if (events && typeof events === 'object') { dispatch = 'workflow_dispatch' in events; const inputs = events.workflow_dispatch?.inputs; if (inputs && typeof inputs === 'object' && !Array.isArray(inputs)) declared = inputs; }
  }
  const inputs = Object.entries(declared).slice(0, MAX_INPUTS).filter(([name]) => /^[A-Za-z_][A-Za-z0-9_-]{0,99}$/.test(name)).map(([name, raw]) => {
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, type = TYPES.has(o.type) ? o.type : 'string';
    return { name, description: typeof o.description === 'string' ? o.description.slice(0, 500) : '', required: o.required === 'true', type,
      default: typeof o.default === 'string' ? o.default.slice(0, 1000) : '', ...(type === 'choice' ? { options: (Array.isArray(o.options) ? o.options : []).slice(0, 100).map(x => String(x).slice(0, 200)) } : {}) };
  });
  return { file, title: title || file, dispatch, inputs, ...(publishesRelease(text, file) ? { blocked: true, blockedReason: BLOCKED_REASON } : {}) };
}

/** Every workflow file in this checkout, by title. A folder that is not there is an empty list. */
export function listWorkflows(dir) {
  let names = [];
  try { names = readdirSync(dir).filter(n => WORKFLOW_FILE.test(n)); } catch { return []; }
  return names.slice(0, 200).map(file => {
    try { const path = join(dir, file); if (statSync(path).size > MAX_BYTES) throw new Error('too large'); return parseWorkflow(readFileSync(path, 'utf8'), file); }
    catch { return { file, title: file, dispatch: false, inputs: [], ...(BLOCKED_FILE.test(file) ? { blocked: true, blockedReason: BLOCKED_REASON } : {}) }; }
  }).sort((a, b) => a.title.localeCompare(b.title));
}

/** The inputs of a start, checked against what the file declares: only its names, a choice from its list, every required one
 *  filled. Returns what to send, or the sentence that says what is wrong. Pure. */
export function checkInputs(workflow, given) {
  if (given !== undefined && (given === null || typeof given !== 'object' || Array.isArray(given))) return { ok: false, why: 'The inputs could not be read.' };
  const values = given ?? {}, known = new Map(workflow.inputs.map(i => [i.name, i])), send = {};
  for (const name of Object.keys(values)) if (!known.has(name)) return { ok: false, why: 'This workflow asks for no such input.' };
  for (const i of workflow.inputs) {
    const raw = values[i.name] ?? '', v = typeof raw === 'boolean' || typeof raw === 'number' ? String(raw) : raw;
    // eslint-disable-next-line no-control-regex -- control characters are what is refused
    if (typeof v !== 'string' || v.length > 4000 || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(v)) return { ok: false, why: `“${i.name}” holds something GitHub does not take.` };
    if (!v.trim()) { if (i.required && !i.default) return { ok: false, why: `Fill in “${i.name}” first.` }; continue; }
    if (i.type === 'choice' && !i.options.includes(v)) return { ok: false, why: `“${i.name}” is not one of its choices.` };
    if (i.type === 'boolean' && v !== 'true' && v !== 'false') return { ok: false, why: `“${i.name}” is yes or no.` };
    if (i.type === 'number' && !Number.isFinite(Number(v))) return { ok: false, why: `“${i.name}” is a number.` };
    send[i.name] = v;
  }
  return { ok: true, inputs: send };
}
