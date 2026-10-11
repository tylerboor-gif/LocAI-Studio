// ── Seed lab (v3.9) ──────────────────────────────────────────────────────────
// Lock the seed, sweep one or two parameters, and read the result as a grid.
//
// This is the one feature in the app that no cloud provider can offer: none of
// them gives you a stable seed across runs, so "change one thing and hold
// everything else still" is only possible on your own machine.
//
// IMPORTANT — the seed primitive already existed before this file. Both backends
// resolve, apply, report and archive a seed today (ComfyImage picks it
// client-side; ForgeImage sends -1 and reads the real one back out of A1111's
// info blob; comfy.ts sets noise_seed / seed by class type). The seed lab is an
// ORCHESTRATION layer over working primitives, not new plumbing.

export interface AxisOption { value: string | number; label: string }

export interface Axis {
  id: string;
  label: string;
  /** Tooltip: what this parameter actually does, in plain language */
  hint: string;
  kind: 'enum' | 'number';
  /** For enums — the values this backend/graph actually accepts */
  options?: Array<string | number>;
  min?: number;
  max?: number;
  step?: number;
  /** A sensible starting sweep, so the lab is useful before you understand it */
  preset: Array<string | number>;
  /** Applied to a copy of the backend UI state */
  apply: (state: Record<string, unknown>, value: string | number) => Record<string, unknown>;
}

export interface GridCell {
  index: number;
  x: number;
  y: number;
  xValue: string | number;
  yValue: string | number;
  status: 'pending' | 'running' | 'done' | 'failed';
  imageUri?: string;
  entryId?: string;
  error?: string;
  ms?: number;
}

export interface GridPlan {
  gridId: string;
  xAxis: Axis | null;
  yAxis: Axis | null;
  xValues: Array<string | number>;
  yValues: Array<string | number>;
  seed: number;
  cells: GridCell[];
}

export const MAX_CELLS = 36;

export function planGrid(
  xAxis: Axis | null,
  xValues: Array<string | number>,
  yAxis: Axis | null,
  yValues: Array<string | number>,
  seed: number,
): GridPlan {
  // A single-axis sweep is a 1-row grid, not a special case. Keeping one shape
  // means the runner and the renderer never branch on dimensionality.
  const xs = xAxis && xValues.length ? xValues : [''];
  const ys = yAxis && yValues.length ? yValues : [''];
  const cells: GridCell[] = [];
  let index = 0;
  for (let y = 0; y < ys.length; y++) {
    for (let x = 0; x < xs.length; x++) {
      cells.push({ index: index++, x, y, xValue: xs[x], yValue: ys[y], status: 'pending' });
    }
  }
  return { gridId: crypto.randomUUID(), xAxis, yAxis, xValues: xs, yValues: ys, seed, cells };
}

/** Applies a cell's coordinates to a copy of the backend state. */
export function stateForCell(
  base: Record<string, unknown>,
  plan: GridPlan,
  cell: GridCell,
): Record<string, unknown> {
  let s = { ...base };
  if (plan.xAxis && cell.xValue !== '') s = plan.xAxis.apply(s, cell.xValue);
  if (plan.yAxis && cell.yValue !== '') s = plan.yAxis.apply(s, cell.yValue);
  return s;
}

/** Human-readable coordinate, used in the archive entry and the cell tooltip. */
export function describeCell(plan: GridPlan, cell: GridCell): string {
  const bits: string[] = [];
  if (plan.xAxis && cell.xValue !== '') bits.push(`${plan.xAxis.label} ${cell.xValue}`);
  if (plan.yAxis && cell.yValue !== '') bits.push(`${plan.yAxis.label} ${cell.yValue}`);
  return bits.join(' · ');
}

/** Rough wall-clock estimate. Local generation is free but not fast, and the
 *  time is the thing worth showing before committing to a run. */
export function estimateMinutes(cells: number, secondsPerCell: number): string {
  const total = cells * secondsPerCell;
  if (total < 90) return `≈ ${Math.round(total)}s`;
  return `≈ ${Math.round(total / 60)} min`;
}

/** Evenly spaced numeric sweep, rounded so the labels stay readable. */
export function numericSweep(min: number, max: number, count: number, decimals = 1): number[] {
  if (count <= 1) return [min];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = min + ((max - min) * i) / (count - 1);
    out.push(Number(v.toFixed(decimals)));
  }
  return out;
}

// ── Axis catalogues ──────────────────────────────────────────────────────────

const num = (state: Record<string, unknown>, key: string, v: string | number) =>
  ({ ...state, [key]: Number(v) });
const str = (state: Record<string, unknown>, key: string, v: string | number) =>
  ({ ...state, [key]: String(v) });

/**
 * Forge axes. A1111's parameter surface is a FIXED, PUBLISHED contract, so this
 * list can be written down — unlike unComfy's, which has to be discovered.
 */
export function forgeAxes(opts: {
  samplers: string[];
  schedulers: string[];
  checkpoints: string[];
  loraNames: string[];
}): Axis[] {
  const axes: Axis[] = [
    {
      id: 'sampler', label: 'Sampler', kind: 'enum',
      hint: 'The algorithm that turns noise into an image. Different samplers reach different results from the same seed — this is usually the first thing worth pinning down for a new checkpoint.',
      options: opts.samplers,
      preset: opts.samplers.slice(0, 4),
      apply: (s, v) => str(s, 'sampler', v),
    },
    {
      id: 'scheduler', label: 'Scheduler', kind: 'enum',
      hint: 'How noise is stepped down over the run. Karras is the usual default; the difference is subtle but real at low step counts.',
      options: opts.schedulers,
      preset: opts.schedulers.slice(0, 3),
      apply: (s, v) => str(s, 'scheduler', v),
    },
    {
      id: 'steps', label: 'Steps', kind: 'number',
      hint: 'How many denoising passes. Quality plateaus — finding where yours plateaus makes every future generation faster for free.',
      min: 1, max: 80, step: 1,
      preset: [10, 20, 30, 45],
      apply: (s, v) => num(s, 'steps', v),
    },
    {
      id: 'cfgScale', label: 'CFG scale', kind: 'number',
      hint: 'How hard the model is pushed to obey the prompt. Too low drifts off-prompt; too high burns contrast and mangles detail.',
      min: 1, max: 20, step: 0.5,
      preset: [4, 7, 11],
      apply: (s, v) => num(s, 'cfgScale', v),
    },
  ];

  if (opts.checkpoints.length > 1) {
    axes.push({
      id: 'checkpoint', label: 'Checkpoint', kind: 'enum',
      hint: 'The model itself. Sweeping checkpoints at a locked seed is the fairest comparison you can make between them — same noise, same prompt, same everything else.',
      options: opts.checkpoints,
      preset: opts.checkpoints.slice(0, 3),
      apply: (s, v) => str(s, 'checkpoint', v),
    });
  }

  if (opts.loraNames.length) {
    axes.push({
      id: 'loraWeight', label: `LoRA weight · ${opts.loraNames[0]}`, kind: 'number',
      hint: 'Strength of the first LoRA in the stack. The gap between subtle and cartoonish is narrow and checkpoint-dependent, which is exactly what a sweep is for. Forge accepts −5 to 5.',
      min: -5, max: 5, step: 0.1,
      preset: [0, 0.4, 0.8, 1.2],
      apply: (s, v) => {
        const loras = (s.loras as Array<{ weight: number }> | undefined) ?? [];
        if (!loras.length) return s;
        const next = loras.map((l, i) => i === 0 ? { ...l, weight: Number(v) } : l);
        return { ...s, loras: next };
      },
    });
  }

  return axes;
}

/**
 * unComfy axes, DERIVED rather than declared.
 *
 * Which parameters exist depends on the resolved graph: Flux exposes guidance
 * and has no CFG worth sweeping, a workflow with no LoRA loader has no weight
 * axis, and a custom workflow may have neither. Hardcoding "CFG scale" here
 * would render a control that silently does nothing on Flux — the same class of
 * failure the graph pruning in v3.2.3 exists to prevent.
 */
export function comfyAxes(opts: {
  samplers: string[];
  schedulers: string[];
  unets: string[];
  loraCount: number;
  loraName?: string;
  /** True when the graph routes through FluxGuidance rather than a CFG sampler */
  hasGuidance: boolean;
  usingCustomWorkflow: boolean;
}): Axis[] {
  const axes: Axis[] = [
    {
      id: 'sampler', label: 'Sampler', kind: 'enum',
      hint: 'The sampling algorithm. euler is the safe default for Flux; others change the character of fine detail.',
      options: opts.samplers,
      preset: opts.samplers.slice(0, 4),
      apply: (s, v) => str(s, 'sampler', v),
    },
    {
      id: 'scheduler', label: 'Scheduler', kind: 'enum',
      hint: 'The noise schedule. simple and beta behave differently at very low step counts, which is where distilled Flux models live.',
      options: opts.schedulers,
      preset: opts.schedulers.slice(0, 3),
      apply: (s, v) => str(s, 'scheduler', v),
    },
    {
      id: 'steps', label: 'Steps', kind: 'number',
      hint: 'Denoising passes. Distilled models (klein, schnell) are trained for about 4 and gain little above that — sweeping proves it for your model rather than trusting a forum post.',
      min: 1, max: 60, step: 1,
      preset: [4, 8, 16, 28],
      apply: (s, v) => num(s, 'steps', v),
    },
  ];

  if (opts.hasGuidance) {
    axes.push({
      id: 'guidance', label: 'Guidance', kind: 'number',
      hint: 'Flux\'s prompt-adherence control, and NOT the same thing as CFG — it is baked into the model rather than applied as classifier-free guidance. Low values are loose and painterly, high values literal and stiff.',
      min: 0, max: 10, step: 0.1,
      preset: [2.0, 2.5, 3.5, 5.0],
      apply: (s, v) => num(s, 'guidance', v),
    });
  } else {
    axes.push({
      id: 'cfg', label: 'CFG', kind: 'number',
      hint: 'Classifier-free guidance strength. Distilled Flux variants expect 1 and break above it; SD-style checkpoints want 5–8.',
      min: 1, max: 15, step: 0.5,
      preset: [1, 2, 4, 7],
      apply: (s, v) => num(s, 'cfg', v),
    });
  }

  if (opts.unets.length > 1 && !opts.usingCustomWorkflow) {
    axes.push({
      id: 'unet', label: 'Model', kind: 'enum',
      hint: 'The diffusion model. A locked seed makes this the cleanest model comparison available — identical noise into every one.',
      options: opts.unets,
      preset: opts.unets.slice(0, 3),
      apply: (s, v) => str(s, 'unet', v),
    });
  }

  if (opts.loraCount > 0) {
    axes.push({
      id: 'loraWeight', label: `LoRA weight${opts.loraName ? ` · ${opts.loraName}` : ''}`, kind: 'number',
      hint: 'Strength of the first LoRA in the stack. Sweeping it is the fastest way to find the point where style arrives without swamping the subject. Range −5 to 5.',
      min: -5, max: 5, step: 0.1,
      preset: [0, 0.4, 0.8, 1.2],
      apply: (s, v) => {
        const loras = (s.loras as Array<{ weight: number }> | undefined) ?? [];
        if (!loras.length) return s;
        return { ...s, loras: loras.map((l, i) => i === 0 ? { ...l, weight: Number(v) } : l) };
      },
    });
  }

  return axes;
}
