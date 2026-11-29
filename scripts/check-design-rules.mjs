#!/usr/bin/env node
// v6.8.6.4 Gate 5 — design lint (docs/DESIGN_RULES.md). Runs before every build (`npm run build`) and in the quick lane.
// Fails on, outside src/components/ui/ (the shared building blocks):
//   · a raw checkbox for a setting       — `type="checkbox"` in a .tsx file   (use <Toggle>)
//   · a native select                     — `<select` in a .tsx file            (use <Select>)
//   · on TIA's pages (v6.8.8.3 Gate C): any raw checkbox, native select or opaque card at all (no allowlist)
//   · a new ad-hoc card style             — a CSS class whose name contains "card" that is not already defined, or an
//                                           inline style with both boxShadow and borderRadius     (use <Surface>)
// Code written before this rule is grandfathered in scripts/design-rules-allowlist.json, per file and per count. The
// allowlist only shrinks: a file may lose violations, never gain them, and a file not listed may have none.
// `--update` rewrites the allowlist down to today's counts (it never raises a count or adds a file).
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const UI_DIR = 'src/components/ui/';
export const BLOCKS_CSS = 'src/styles/78-ui-blocks.css';
const ALLOWLIST = join(ROOT, 'scripts/design-rules-allowlist.json');

const walk = (dir, ext, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { if (name !== 'node_modules') walk(p, ext, out); }
    else if (p.endsWith(ext)) out.push(relative(ROOT, p).replace(/\\/g, '/'));
  }
  return out;
};
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
const count = (src, re) => (src.match(re) ?? []).length;

export const CHECKBOX = /type\s*=\s*(?:"checkbox"|'checkbox'|\{\s*['"]checkbox['"]\s*\})/g;
export const SELECT = /<select[\s>]/g;
/** An inline style object carrying both a shadow and a radius: a card made on the spot. */
export function inlineCards(src) {
  let n = 0;
  for (const m of src.matchAll(/style=\{\{([^}]*)\}\}/g)) if (/boxShadow\s*:/.test(m[1]) && /borderRadius\s*:/.test(m[1])) n++;
  return n;
}
/** Class names containing "card" that a stylesheet defines (in a selector). */
export function cardClasses(css) {
  const out = new Set();
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const block of clean.split('{')) {
    const sel = block.split('}').pop() ?? '';
    for (const m of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) if (/card/i.test(m[1])) out.add(m[1]);
  }
  return out;
}

/* ── v6.8.8.3 Gate C: TIA's pages are held to zero, with no allowlist ────────────────────────────────────────────────
   On her pages a raw checkbox, a native <select> or an opaque card fails, whatever the allowlist says. Her pages are the
   files below (her components, her tab's pages, Check-up, the Desk Lab, This Mac). "Opaque card" = one of the card
   classes her pages used before the blocks, on an element that does not also take the shared glass through
   78-ui-blocks.css (every one of them does today, so the class may stay; a new such class may not appear). */
export const TIA_FILES = [/^src\/components\/Tai[A-Z][^/]*\.tsx$/, /^src\/components\/tai\//, /^src\/components\/insights\//, /^src\/components\/desklab\//,
  /^src\/pages\/(TestLab|TiaCheckup)\.tsx$/, /^src\/components\/(TestLabShell|TestLabGreeting|TiaQuotaChip|DeskLab|NativeCapabilitiesLab|LookSourcesSettings|CalendarPreviewCard|HandsWindowInspection|NativeHandsRehearsal|SleepHealth|PccQuotaLine|PrivateCloudToday|RoutingLab|ModelSawPanel|CapabilitySwitch)\.tsx$/];
export const isTiaFile = (f) => TIA_FILES.some(re => re.test(f));
/** The card classes her pages carried before the blocks; 78-ui-blocks.css gives each the shared glass. Any other class with "card" in its name on her pages is a new opaque card. */
export const TIA_GLASS_CARDS = new Set(['ttune-card', 'ttune-card-head', 'ttune-diag-card', 'taui-minutes-card', 'taui-model-card', 'toolcard', 'toolcard-actions', 'toolcard-btn', 'tai-toolcard', 'tai-toolcard-q', 'tai-toolcard-actions', 'tai-toolcard-chip', 'tai-toolcard-field', 'tai-toolcard-label', 'tai-toolcard-note', 'tai-diag-cards']);
export function tiaViolations(root = ROOT) {
  const out = [];
  for (const abs of walk(join(root, 'src'), '.tsx')) {
    // `walk` gives paths relative to the repository; under another root (a test's folder) they are made relative to it.
    const f = root === ROOT ? abs : relative(root, join(ROOT, abs)).replace(/\\/g, '/');
    if (!isTiaFile(f)) continue;
    const src = stripComments(readFileSync(join(root, f), 'utf8'));
    const c = count(src, CHECKBOX), s = count(src, SELECT), i = inlineCards(src);
    if (c) out.push(`${f}: ${c} raw checkbox on TIA's pages (use <Toggle>)`);
    if (s) out.push(`${f}: ${s} native <select> on TIA's pages (use <Segmented> or <Select>)`);
    if (i) out.push(`${f}: ${i} inline card style on TIA's pages (use <Surface>)`);
    for (const m of src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) for (const cls of (m[1] ?? m[2] ?? '').split(/[\s${}?:'"]+/)) if (/card/i.test(cls) && /^[a-z][\w-]*$/.test(cls) && !TIA_GLASS_CARDS.has(cls) && !cls.startsWith('ui-')) out.push(`${f}: opaque card class .${cls} on TIA's pages (use <Surface>)`);
  }
  return out;
}

/* ── v6.8.8.3 corrective G2: no caret folds on TIA's pages (docs/DESIGN_RULES.md) ─────────────────────────────────────
   Detail opens on demand in a popover, an inspector or a tab. A <Disclosure> or <details> on her pages is counted per file;
   the count may only shrink (the allowlist's `tiaFolds`). Raw diagnostics behind an explicit "Diagnostics" view are the one
   exception: a fold whose title or summary says "Diagnostics" is not counted. */
export const FOLD = /<(?:Disclosure|details)\b/g;
export const DIAGNOSTIC_FOLD = /<Disclosure\b[^>]*\btitle=(?:"[^"]*Diagnostic|\{[^}]*Diagnostic)|<details\b[^>]*>\s*<summary[^>]*>[^<]*Diagnostic/g;
export const tiaFolds = (src) => Math.max(0, count(src, FOLD) - count(src, DIAGNOSTIC_FOLD));
export function scan(root = ROOT) {
  const files = { checkbox: {}, select: {}, inlineCard: {}, tiaFolds: {} };
  for (const f of walk(join(root, 'src'), '.tsx')) {
    if (f.startsWith(UI_DIR)) continue;
    const src = stripComments(readFileSync(join(root, f), 'utf8'));
    const c = count(src, CHECKBOX), s = count(src, SELECT), i = inlineCards(src), d = isTiaFile(f) ? tiaFolds(src) : 0;
    if (c) files.checkbox[f] = c; if (s) files.select[f] = s; if (i) files.inlineCard[f] = i; if (d) files.tiaFolds[f] = d;
  }
  const classes = new Set();
  for (const f of walk(join(root, 'src'), '.css')) { if (f === BLOCKS_CSS) continue; for (const c of cardClasses(readFileSync(join(root, f), 'utf8'))) classes.add(c); }
  return { ...files, cardClasses: [...classes].sort() };
}

export function check(current, allowed) {
  const problems = [], shrinkable = [];
  for (const kind of ['checkbox', 'select', 'inlineCard', 'tiaFolds']) {
    const what = { checkbox: 'raw checkbox (use <Toggle>)', select: 'native <select> (use <Select>)', inlineCard: 'inline card style (use <Surface>)', tiaFolds: 'caret fold on TIA\'s pages (open detail in a popover, inspector or tab)' }[kind];
    for (const [f, n] of Object.entries(current[kind])) {
      const a = allowed[kind]?.[f] ?? 0;
      if (n > a) problems.push(`${f}: ${n} ${what}${a ? ` (allowed ${a} from before v6.8.6.4)` : ''}`);
      else if (n < a) shrinkable.push(`${f}: ${kind} ${a} → ${n}`);
    }
    for (const [f, a] of Object.entries(allowed[kind] ?? {})) if (!current[kind][f] && a) shrinkable.push(`${f}: ${kind} ${a} → 0`);
  }
  const known = new Set(allowed.cardClasses ?? []);
  for (const c of current.cardClasses) if (!known.has(c)) problems.push(`new ad-hoc card style .${c} (use <Surface> from src/components/ui; card styles live only in ${BLOCKS_CSS})`);
  for (const c of known) if (!current.cardClasses.includes(c)) shrinkable.push(`card class .${c} no longer defined`);
  return { problems, shrinkable };
}

/** The allowlist rewritten down to what exists now (never up). */
export function shrink(current, allowed) {
  const out = { note: allowed.note, checkbox: {}, select: {}, inlineCard: {}, tiaFolds: {}, cardClasses: [] };
  for (const kind of ['checkbox', 'select', 'inlineCard', 'tiaFolds']) for (const [f, a] of Object.entries(allowed[kind] ?? {})) { const n = Math.min(a, current[kind][f] ?? 0); if (n) out[kind][f] = n; }
  out.cardClasses = (allowed.cardClasses ?? []).filter(c => current.cardClasses.includes(c));
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const allowed = JSON.parse(readFileSync(ALLOWLIST, 'utf8'));
  const current = scan();
  if (process.argv.includes('--update')) {
    writeFileSync(ALLOWLIST, JSON.stringify(shrink(current, allowed), null, 1) + '\n');
    console.log('design-rules allowlist shrunk to today’s counts (never raised).');
  }
  const { problems, shrinkable } = check(current, process.argv.includes('--update') ? shrink(current, allowed) : allowed);
  problems.push(...tiaViolations());
  if (shrinkable.length) console.log(`NOTE ${shrinkable.length} grandfathered item(s) are gone; run \`node scripts/check-design-rules.mjs --update\` to shrink the allowlist.`);
  if (problems.length) {
    console.error(`Design rules (docs/DESIGN_RULES.md): ${problems.length} violation(s) outside ${UI_DIR}:`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    process.exit(1);
  }
  console.log('Design rules: PASS (no new raw checkboxes, native selects or ad-hoc card styles).');
}
