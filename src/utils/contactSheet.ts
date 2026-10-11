// ── Reference contact sheets: canvas composite, no network (v4.10) ──────────
//
// The visible half of "build both a data object and a visible artifact"
// (build plan §0.1(3)). A reference's data — members, roles, voices — is what
// gets sent to xAI; this file draws what it LOOKS like, entirely on a canvas,
// so a built reference has something you can point at in the Gallery.
//
// Nothing here makes a network call. That is the point: the sheet costs
// nothing to produce regardless of whether the reference's remoteCache is on
// or off, so it exists for every reference unconditionally.
//
// Ty (Q1, 18 Aug 2026): the sheet is a normal archive entry, spend-tracked
// (honestly at $0 — nothing was called), filterable, and shown in the default
// Gallery view. Ty (Q2): "Unbuild Reference" keeps the sheet — it is a real
// artifact that may have been used elsewhere, independent of the reference
// data that produced it. Ty (Q3): the sheet's aspect matches whatever aspect
// the reference was last generated at, not a fixed size — see `aspect` below.

import type { CollectionDef, ReferenceRole } from './collections';
import type { GenerationMode } from '../types';

export type SheetAspect = '16:9' | '9:16' | '1:1';

export interface SheetInput {
  name: string;
  /** Already-prepared image data URIs (e.g. from
   *  referenceSpec.collectReferenceDataUris), in reference order. */
  members: Array<{ dataUri: string; role: ReferenceRole; note?: string }>;
  voiceNames: string[];
  /** Ty Q3 — matches ReferenceSpec.lastAspect. Undefined (no generation run
   *  yet) is treated as 16:9, which doubles as the "auto" default. */
  aspect?: SheetAspect;
}

export interface SheetResult {
  dataUri: string;
  width: number;
  height: number;
}

const BG = '#141414';        // matches --bg2 in index.css
const CARD_BG = '#1e1e1e';   // matches --bg3
const BORDER = '#2a2a2a';
const TEXT = '#f0f0f0';
const TEXT_DIM = '#888888';
const ACCENT = '#5E6AD2';

const CELL_GAP = 12;
const CELL_RADIUS = 8;

const ROLE_LABELS_LOCAL: Record<ReferenceRole, string> = {
  subject: 'Subject', outfit: 'Outfit', object: 'Object',
  location: 'Location', style: 'Style', other: 'Reference',
};

/** Canvas pixel dimensions for a given aspect. 16:9/undefined is the
 *  1600×900 "auto" default this whole feature was originally speced around;
 *  9:16 and 1:1 derive from the same total-area budget. */
function dimsFor(aspect: SheetAspect | undefined): { w: number; h: number } {
  switch (aspect) {
    case '9:16': return { w: 900, h: 1600 };
    case '1:1': return { w: 1200, h: 1200 };
    case '16:9':
    default: return { w: 1600, h: 900 };
  }
}

/**
 * Grid shape by member count. Chosen so the grid always has exactly
 * memberCount + 1 cells (every image plus one caption cell, filled last, in
 * row-major order) with no wasted cells, and stays landscape-leaning
 * (more columns than rows) so it letterboxes reasonably under any canvas
 * aspect — the grid's own column/row counts do NOT change with aspect; only
 * the canvas pixel dimensions do, via dimsFor(). A tall (9:16) sheet just
 * gets tall cells, not a different grid shape.
 *
 * memberCount 0 is handled separately (renderCaptionOnlySheet) and never
 * reaches this table.
 */
const GRID_SHAPE: Record<number, { cols: number; rows: number }> = {
  1: { cols: 2, rows: 1 },  // 2 cells: 1 image + caption
  2: { cols: 3, rows: 1 },  // 3 cells: 2 images + caption
  3: { cols: 2, rows: 2 },  // 4 cells: 3 images + caption
  4: { cols: 3, rows: 2 },  // 6 cells: 4 images + caption, 1 blank
  5: { cols: 3, rows: 2 },  // 6 cells: 5 images + caption
  6: { cols: 4, rows: 2 },  // 8 cells: 6 images + caption, 1 blank
  7: { cols: 4, rows: 2 },  // 8 cells: 7 images + caption
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
  return s + '…';
}

function loadImage(dataUri: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // caller draws a placeholder cell instead
    img.src = dataUri;
  });
}

/** Draws one image cell: card background, the image letterboxed (contain,
 *  never cropped) and centred, then the ordinal/role/note overlay text. A
 *  failed decode draws the same chrome with "Image unavailable" instead —
 *  the sheet still builds; one bad member does not block the rest. */
async function drawImageCell(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  index: number, member: { dataUri: string; role: ReferenceRole; note?: string }
) {
  ctx.save();
  roundRect(ctx, x, y, w, h, CELL_RADIUS);
  ctx.clip();
  ctx.fillStyle = CARD_BG;
  ctx.fillRect(x, y, w, h);

  const pad = CELL_GAP;
  const img = await loadImage(member.dataUri);
  if (img && img.width > 0 && img.height > 0) {
    const availW = w - pad * 2, availH = h - pad * 2;
    const scale = Math.min(availW / img.width, availH / img.height, 1) || Math.min(availW / img.width, availH / img.height);
    const dw = img.width * scale, dh = img.height * scale;
    const dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = TEXT_DIM;
    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Image unavailable', x + w / 2, y + h / 2);
  }

  // Ordinal, top-left — a small filled pill so it reads over any image.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const ord = String(index + 1);
  ctx.font = '700 12px Inter, sans-serif';
  const ordW = Math.max(20, ctx.measureText(ord).width + 14);
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  roundRect(ctx, x + 8, y + 8, ordW, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(ord, x + 8 + ordW / 2 - ctx.measureText(ord).width / 2, y + 8 + 11);

  // Role label bottom-left, note beneath it if present — both over a gradient
  // scrim so they stay legible on a bright source image.
  const scrimH = member.note ? 54 : 34;
  const grad = ctx.createLinearGradient(0, y + h - scrimH, 0, y + h);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y + h - scrimH, w, scrimH);

  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncate(ctx, ROLE_LABELS_LOCAL[member.role], w - 16), x + 8, y + h - (member.note ? 34 : 14));
  if (member.note) {
    ctx.font = '11px Inter, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(truncate(ctx, member.note, w - 16), x + 8, y + h - 14);
  }

  ctx.restore();
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, CELL_RADIUS);
  ctx.stroke();
}

/** Draws the reserved caption cell: reference name, member/voice counts, and
 *  up to three voice names (more are summarized as "+N more"). */
function drawCaptionCell(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  name: string, memberCount: number, voiceNames: string[]
) {
  roundRect(ctx, x, y, w, h, CELL_RADIUS);
  ctx.fillStyle = CARD_BG;
  ctx.fill();
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, CELL_RADIUS);
  ctx.stroke();

  const pad = CELL_GAP + 4;
  let cy = y + pad + 6;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 9px Inter, sans-serif';
  ctx.fillText('REFERENCE', x + pad, cy);
  cy += 20;

  ctx.fillStyle = TEXT;
  ctx.font = '700 16px Inter, sans-serif';
  ctx.fillText(truncate(ctx, name, w - pad * 2), x + pad, cy);
  cy += 22;

  ctx.fillStyle = TEXT_DIM;
  ctx.font = '11px Inter, sans-serif';
  const summary = memberCount
    ? `${memberCount} image${memberCount === 1 ? '' : 's'}${voiceNames.length ? ` · ${voiceNames.length} voice${voiceNames.length === 1 ? '' : 's'}` : ''}`
    : `${voiceNames.length} voice${voiceNames.length === 1 ? '' : 's'}`;
  ctx.fillText(summary, x + pad, cy);
  cy += 22;

  if (voiceNames.length && cy < y + h - pad) {
    const shown = voiceNames.slice(0, 3);
    const extra = voiceNames.length - shown.length;
    ctx.fillStyle = TEXT_DIM;
    ctx.font = '10.5px Inter, sans-serif';
    for (const vn of shown) {
      if (cy > y + h - pad) break;
      ctx.fillText(`♪ ${vn}`, x + pad, cy);
      cy += 16;
    }
    if (extra > 0 && cy <= y + h - pad) ctx.fillText(`+${extra} more`, x + pad, cy);
  }
}

/** memberCount === 0 path: voices only, no images. The whole canvas is one
 *  caption block on the app background — still saved (Ty Q1), since a
 *  voice-only reference should still have a chip thumbnail. */
async function renderCaptionOnlySheet(input: SheetInput): Promise<SheetResult> {
  const { w, h } = dimsFor(input.aspect);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  const pad = 40;
  drawCaptionCell(ctx, pad, pad, w - pad * 2, h - pad * 2, input.name, 0, input.voiceNames);
  return { dataUri: canvas.toDataURL('image/jpeg', 0.9), width: w, height: h };
}

/**
 * Renders a reference's contact sheet entirely on a canvas — no network call.
 * Deterministic layout by member count (GRID_SHAPE); every source is a
 * same-origin data URI already decoded from IndexedDB, so the canvas can never
 * be tainted (a cross-origin image would taint it and block toDataURL — that
 * cannot happen here, and if it somehow did, toDataURL throwing IS the correct
 * behaviour rather than silently exporting a blank image).
 */
export async function renderContactSheet(input: SheetInput): Promise<SheetResult> {
  if (input.members.length === 0) return renderCaptionOnlySheet(input);

  const { w, h } = dimsFor(input.aspect);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);

  const shape = GRID_SHAPE[Math.min(input.members.length, 7)];
  const totalCells = shape.cols * shape.rows;
  const outerPad = 24;
  const gridW = w - outerPad * 2, gridH = h - outerPad * 2;
  const cellW = (gridW - CELL_GAP * (shape.cols - 1)) / shape.cols;
  const cellH = (gridH - CELL_GAP * (shape.rows - 1)) / shape.rows;

  const jobs: Array<Promise<void>> = [];
  for (let i = 0; i < input.members.length; i++) {
    const col = i % shape.cols, row = Math.floor(i / shape.cols);
    const x = outerPad + col * (cellW + CELL_GAP);
    const y = outerPad + row * (cellH + CELL_GAP);
    jobs.push(drawImageCell(ctx, x, y, cellW, cellH, i, input.members[i]));
  }
  await Promise.all(jobs);

  // The caption always lands in the LAST cell of the grid, row-major — which
  // is memberCount's own position when the grid has exactly memberCount + 1
  // cells, or later (with blank cells before it) when the table rounded up.
  const captionIndex = totalCells - 1;
  const capCol = captionIndex % shape.cols, capRow = Math.floor(captionIndex / shape.cols);
  const capX = outerPad + capCol * (cellW + CELL_GAP);
  const capY = outerPad + capRow * (cellH + CELL_GAP);
  drawCaptionCell(ctx, capX, capY, cellW, cellH, input.name, input.members.length, input.voiceNames);

  return { dataUri: canvas.toDataURL('image/jpeg', 0.9), width: w, height: h };
}

// ── Archive integration ──────────────────────────────────────────────────────

/** The minimal shape saveSheetToArchive needs from a HistoryEntry — kept
 *  narrow rather than importing the full type, so this file does not need to
 *  track every field a generation-producing page fills in. The caller (the
 *  Reference Builder) passes its real addEntryFiled-equivalent, which expects
 *  the full HistoryEntry; this satisfies that by construction since every
 *  field named here is also a field on HistoryEntry. */
export interface SheetArchiveEntry {
  id: string;
  mode: GenerationMode;
  provider: string;
  prompt: string;
  inputImageUrl: string;
  outputUrl: string;
  thumbnailUrl?: string;
  timestamp: number;
  estimatedCost: number;
  collections?: string[];
}

/**
 * Writes (or overwrites) the archive entry for a reference's contact sheet.
 *
 * `replaceEntryId` is `spec.sheetEntryId` from a previous build — when
 * present, the SAME id is reused so this is an overwrite, not a new entry
 * (Ty Q1/D6: rebuilding replaces the sheet rather than accumulating a new one
 * every time). `addEntry` is the host page's real archive-write function
 * (App.tsx's `addEntryFiled` or equivalent) — this module never touches
 * IndexedDB directly, keeping exactly one write path for the archive.
 *
 * mode is 'reference-sheet', provider is 'local', estimatedCost is 0 — not a
 * placeholder, an honest cost: nothing was called. collections includes the
 * reference's own collection id, so the sheet is filterable by it like any
 * other member (though referenceSpec.isImageMode excludes it from being used
 * AS a reference image — a sheet cannot reference itself).
 */
export async function saveSheetToArchive(
  sheet: SheetResult,
  def: CollectionDef,
  /** The host page's real archive-write function (e.g. App.tsx's
   *  addEntryFiled). Its return value is IGNORED — see the comment below —
   *  so this accepts whatever shape a real writer actually has, void included. */
  addEntry: (entry: SheetArchiveEntry) => unknown,
  replaceEntryId?: string
): Promise<string> {
  const entry: SheetArchiveEntry = {
    id: replaceEntryId ?? crypto.randomUUID(),
    mode: 'reference-sheet',
    provider: 'local',
    prompt: `Reference sheet — ${def.name}`,
    inputImageUrl: '',
    outputUrl: sheet.dataUri,
    thumbnailUrl: sheet.dataUri,
    timestamp: Date.now(),
    estimatedCost: 0,
    collections: [def.id],
  };
  // v4.10 — do NOT trust addEntry's return value for the id. The real
  // archive writer (App.tsx's addEntryFiled, wrapping useStorage's addEntry)
  // returns void: HistoryEntry requires its id up front, so every caller
  // already knows it before writing, the same way this function does two
  // lines above. Found while wiring the Reference Builder to a real addEntry
  // in Phase 7 — the original `return addEntry(entry)` would have handed the
  // Builder `undefined` as the "saved" id, silently breaking the rebuild-
  // replaces-not-accumulates guarantee (D6) on the very first build.
  await addEntry(entry);
  return entry.id;
}
