// ── artifactShapes.ts (v6.6.6.4 Gate H) — DETERMINISTIC DELIVERABLE SHAPES ────
//
// A task may declare the file it owes and the SHAPE that file must have. A
// shape validator answers one narrow question — "is this plausibly the kind of
// deliverable asked for, rather than prose about it?" — deterministically and
// for $0. It never judges quality (musical accuracy, design taste): that stays
// with the closing review and the owner.
//
// Adding a shape is adding one entry here. No new branch in hub.ts.

import { meetingMinutesMarkdownShape } from './tai/scribe/minutes';

export interface ShapeResult { passed: boolean; detail: string }
export interface ArtifactShape {
  id: string;
  label: string;
  validate: (text: string) => ShapeResult;
}

/* Replies that describe work instead of delivering it. Checked on every shape. */
const NON_DELIVERABLE = [
  /^\s*(?:i will|i'll|i can|i would|let me|here is a plan|here's a plan|sure[,!]? (?:i|here))/i,
  /please (?:provide|upload|attach|share|send)/i,
  /^\s*(?:unable to|i(?:'m| am) (?:unable|not able)|i cannot|i can't)/i,
];
function nonDeliverable(text: string): string | null {
  const head = text.trim().slice(0, 400);
  for (const rx of NON_DELIVERABLE) if (rx.test(head)) return 'reads as a promise, request or refusal, not the deliverable';
  return null;
}

/**
 * Six-string tablature: at least four string lines (e|, B|, G| … or 1|…6|),
 * each made of tab notation — dashes, bar lines, fret numbers and technique
 * marks (h p b r / \ ~ x ( ) . *). Blank strings ("e|--------|") are legal;
 * the block as a whole must carry at least one fret number.
 */
const TAB_LINE = /^\s*(?:[eBGDAEbgda]|[1-6])\s*[|:]\s*[-0-9|:hpbrx/\\~().*\s]{4,}$/;
export function tablatureShape(text: string): ShapeResult {
  const value = String(text ?? '').trim();
  if (value.length < 60) return { passed: false, detail: 'is too short to be tablature' };
  const nd = nonDeliverable(value);
  if (nd) return { passed: false, detail: nd };
  const lines = value.split(/\r?\n/);
  const tab = lines.filter(l => TAB_LINE.test(l) && (l.match(/-/g) ?? []).length >= 2);
  if (tab.length < 4) return { passed: false, detail: `has ${tab.length} tablature string line${tab.length === 1 ? '' : 's'} (needs at least 4)` };
  if (!tab.some(l => /\d/.test(l.replace(/^\s*[1-6]\s*[|:]/, '')))) return { passed: false, detail: 'has string lines but no fret numbers' };
  return { passed: true, detail: `has substantive tablature structure (${tab.length} string lines)` };
}

export const ARTIFACT_SHAPES: Record<string, ArtifactShape> = {
  tablature: { id: 'tablature', label: 'Guitar tablature', validate: tablatureShape },
  'markdown-document': {
    id: 'markdown-document', label: 'Markdown document',
    validate: text => {
      const v = String(text ?? '').trim();
      const nd = nonDeliverable(v);
      if (nd) return { passed: false, detail: nd };
      if (v.length < 40) return { passed: false, detail: 'is too short to be a document' };
      return /^#{1,6}\s+\S/m.test(v) ? { passed: true, detail: 'is a Markdown document with a heading' } : { passed: false, detail: 'has no Markdown heading' };
    },
  },
  json: {
    id: 'json', label: 'JSON',
    validate: text => { try { JSON.parse(String(text ?? '')); return { passed: true, detail: 'parses as JSON' }; } catch (e) { return { passed: false, detail: `does not parse as JSON (${e instanceof Error ? e.message.slice(0, 80) : 'invalid'})` }; } },
  },
  'html-page': {
    id: 'html-page', label: 'HTML page',
    validate: text => /<(?:!doctype\s+html|html|body)\b/i.test(String(text ?? '')) ? { passed: true, detail: 'is an HTML page' } : { passed: false, detail: 'has no <html>, <body> or doctype' },
  },
  /* v6.8.6.1 Gate C — TIA's meeting minutes (the Markdown form saved to a Project). The structured rules (no invented
     owners or dates) live in tai/scribe/minutes.ts validateMinutes. */
  'meeting-minutes': { id: 'meeting-minutes', label: 'Meeting minutes', validate: meetingMinutesMarkdownShape },
  svg: {
    id: 'svg', label: 'SVG image',
    validate: text => /<svg\b[\s\S]*<\/svg>/i.test(String(text ?? '')) ? { passed: true, detail: 'is an SVG document' } : { passed: false, detail: 'has no complete <svg> element' },
  },
};

export function validateArtifactShape(shape: string | undefined, text: string): ShapeResult | null {
  if (!shape) return null;
  const s = ARTIFACT_SHAPES[shape];
  if (!s) return { passed: false, detail: `declares unknown shape "${shape}"` };
  return s.validate(text);
}
