import { SeedLab, type RunCellArgs } from '../components/SeedLab';
import { GptTips } from '../components/GptTips';
import { comfyAxes } from '../utils/seedLab';
import {
  buildGraph, runComfyJob, newClientId, describeComfySettings, interruptComfy,
  type ComfyUIState, type ComfyCatalog,
} from '../utils/comfy';
import type { HistoryEntry } from '../types';

interface Props {
  state: ComfyUIState;
  catalog: ComfyCatalog;
  connected: boolean;
  prompt: string;
  setPrompt: (v: string) => void;
  negative: string;
  setNegative: (v: string) => void;
  onStateChange: (patch: Partial<ComfyUIState>) => void;
  onGenerated: (entry: HistoryEntry) => void;
  lastSeed?: number | null;
  onOpenBackend?: () => void;
}

export function ComfySeedLabPage({
  state, catalog, connected, prompt, setPrompt, negative, setNegative,
  onStateChange, onGenerated, lastSeed, onOpenBackend,
}: Props) {
  // ── Axes are DERIVED, not declared ──────────────────────────────────────────
  // Which parameters exist depends on the resolved graph. Flux routes prompt
  // adherence through FluxGuidance and has no CFG worth sweeping; a workflow
  // with no LoRA loader has no weight axis; a user's own workflow may have
  // neither. Hardcoding "CFG" here would render a control that silently does
  // nothing — the same failure the schema pruning in v3.2.3 exists to prevent.
  const isFluxLike = state.clipType?.startsWith('flux') ?? false;
  const axes = comfyAxes({
    samplers: catalog.samplers ?? [],
    schedulers: catalog.schedulers ?? [],
    unets: [...(catalog.ggufUnets ?? []), ...(catalog.safeUnets ?? [])],
    loraCount: state.loras.length,
    loraName: state.loras[0]?.name,
    hasGuidance: isFluxLike,
    usingCustomWorkflow: state.useCustomWorkflow,
  });

  async function runCell({ state: cellState, seed, prompt: p, negative: n, gridId, coordinate, signal }: RunCellArgs) {
    const s = cellState as unknown as ComfyUIState;
    const graph = buildGraph('txt2img', { state: s, prompt: p, negative: n, seed }, catalog.nodes, catalog.inputNames);
    // A fresh clientId per cell: the run is sequential, so there is never more
    // than one job in flight, and a stale socket from a cancelled cell cannot
    // leak progress events into the next one.
    const res = await runComfyJob(graph, newClientId(), signal);
    const uri = res.images[0];
    if (!uri) throw new Error('ComfyUI returned no image for this cell');

    const entry = {
      id: crypto.randomUUID(),
      provider: 'comfy',
      mode: 'text-to-image',
      prompt: p,
      negativePrompt: n || undefined,
      model: s.unet || 'comfyui',
      imageResolution: `${s.width}x${s.height}`,
      settings: `${describeComfySettings(s, seed)} · Seed lab: ${coordinate}`,
      outputUrl: uri,
      inputImageUrl: '',
      thumbnailUrl: '',
      timestamp: Date.now(),
      estimatedCost: 0,
      count: 1,
      gridId,
      gridCoordinate: coordinate,
    } as HistoryEntry;
    onGenerated(entry);
    return { imageUri: uri, entryId: entry.id };
  }

  return (
    <SeedLab
      accent="var(--accent)"
      baseState={state as unknown as Record<string, unknown>}
      axes={axes}
      prompt={prompt}
      onPromptChange={setPrompt}
      negative={negative}
      onNegativeChange={setNegative}
      // Flux has no negative conditioning worth exposing — an input that does
      // nothing is worse than no input.
      showNegative={!isFluxLike}
      seed={state.seed}
      seedLocked={state.seedLocked}
      onSeedChange={(seed, locked) => onStateChange({ seed, seedLocked: locked })}
      lastSeed={lastSeed}
      // Flux is slower per image than SDXL, and a distilled 4-step model is much
      // faster than a 28-step one — this is a rough middle, shown as an estimate.
      secondsPerCell={state.steps <= 8 ? 14 : 40}
      connected={connected}
      notConnectedNote={`ComfyUI is not responding${onOpenBackend ? ' — open the Backend tab to start it' : ''}. The seed lab needs it running; nothing here reaches the internet.`}
      runCell={runCell}
      onInterrupt={() => { void interruptComfy(); }}
      presets={[
        ...(isFluxLike
          ? [{ name: 'Find the guidance', note: 'Sweep Flux guidance alone. Low is loose and painterly, high is literal and stiff — the sweet spot moves with the prompt.', xAxisId: 'guidance' }]
          : [{ name: 'Find the CFG', note: 'Sweep CFG alone. Distilled models want 1; SD-style checkpoints want 5–8.', xAxisId: 'cfg' }]),
        { name: 'Steps × guidance', note: 'The two-axis sweep that matters most on Flux — they interact, and neither is readable alone.', xAxisId: 'steps', yAxisId: isFluxLike ? 'guidance' : 'cfg' },
        { name: 'Where steps stop paying', note: 'Distilled Flux is trained for about 4 steps. This proves it for your model instead of trusting a forum post.', xAxisId: 'steps' },
        ...(state.loras.length ? [{ name: 'Dial the LoRA', note: 'Sweep the first LoRA weight from off to heavy.', xAxisId: 'loraWeight' }] : []),
      ]}
      tips={
        <GptTips
          title="How the unComfy seed lab works"
          items={[
            <>A seed is the starting noise. Hold it still and change <strong>one</strong> thing, and any difference you see is caused by that thing. No cloud provider offers a stable seed, so this only works on your own machine.</>,
            <>The axis list is <strong>read from your resolved graph</strong>, not a fixed menu. That is why Flux shows <strong>Guidance</strong> and no CFG — guidance is baked into the model rather than applied as classifier-free guidance, and they are not the same control.</>,
            <>Distilled models (klein, schnell) are trained for roughly 4 steps and gain little above that. "Where steps stop paying" settles it for the model you actually have.</>,
            <>Every cell files into the <strong>Gallery</strong> with its settings and grid position. Models stay loaded between cells, so the first is slow and the rest are quicker.</>,
            <>One image at a time, because that is how your GPU works. A failed cell does not end the run, and <strong>Stop</strong> interrupts ComfyUI mid-image.</>,
            <>Free but not fast, and grids fill the archive quickly — worth watching the storage bar and the backup nag in the Gallery.</>,
          ]}
        />
      }
    />
  );
}
