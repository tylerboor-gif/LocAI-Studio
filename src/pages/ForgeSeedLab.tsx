import { SeedLab, type RunCellArgs } from '../components/SeedLab';
import { GptTips } from '../components/GptTips';
import { forgeAxes } from '../utils/seedLab';
import { txt2img, composeLoras, describeSettings, interruptForge, type ForgeUIState, type ForgeCatalog } from '../utils/forge';
import { APP_VERSION, type HistoryEntry } from '../types';

interface Props {
  state: ForgeUIState;
  catalog: ForgeCatalog;
  connected: boolean;
  prompt: string;
  setPrompt: (v: string) => void;
  negative: string;
  setNegative: (v: string) => void;
  onStateChange: (patch: Partial<ForgeUIState>) => void;
  onGenerated: (entry: HistoryEntry) => void;
  lastSeed?: number | null;
  onOpenBackend?: () => void;
}

// Forge's parameter surface is A1111's PUBLISHED contract, so the axis list can
// be written down. unComfy's cannot — see ComfySeedLab.

export function ForgeSeedLabPage({
  state, catalog, connected, prompt, setPrompt, negative, setNegative,
  onStateChange, onGenerated, lastSeed, onOpenBackend,
}: Props) {
  const axes = forgeAxes({
    // ForgeNamed carries an optional display label; the axis only needs the
    // value A1111 actually accepts, which is `name`.
    samplers: (catalog.samplers ?? []).map(x => x.name),
    schedulers: (catalog.schedulers ?? []).map(x => x.name),
    checkpoints: (catalog.models ?? []).map(m => m.title),
    loraNames: state.loras.map(l => l.name),
  });

  const modelName = (catalog.models ?? []).find(m => m.title === state.checkpoint)?.name
    || state.checkpoint || 'forge';

  async function runCell({ state: cellState, seed, prompt: p, negative: n, gridId, coordinate, signal }: RunCellArgs) {
    const s = cellState as unknown as ForgeUIState;
    const res = await txt2img({
      prompt: composeLoras(p, s.loras),
      negativePrompt: n,
      steps: s.steps,
      cfgScale: s.cfgScale,
      width: s.width,
      height: s.height,
      sampler: s.sampler,
      scheduler: s.scheduler,
      // The seed is the whole point — never -1 here, or the grid compares nothing.
      seed,
      batchSize: 1,
      checkpoint: s.checkpoint || undefined,
      vae: s.vae || undefined,
      restoreFaces: s.restoreFaces,
      hiresFix: s.hiresFix,
      hrScale: s.hrScale,
      hrUpscaler: s.hrUpscaler,
      denoisingStrength: s.denoisingStrength,
    }, signal);

    const uri = res.images[0];
    if (!uri) throw new Error('Forge returned no image for this cell');

    const cellModel = (catalog.models ?? []).find(m => m.title === s.checkpoint)?.name || s.checkpoint || modelName;
    const entry = {
      id: crypto.randomUUID(),
      provider: 'forge',
      mode: 'text-to-image',
      prompt: p,
      negativePrompt: n || undefined,
      model: cellModel,
      imageResolution: `${s.width}x${s.height}`,
      // The coordinate goes in the archived settings so a cell still explains
      // itself months later, outside the grid that produced it.
      settings: `${describeSettings(s, seed, cellModel)} · Seed lab: ${coordinate}`,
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
      showNegative
      seed={state.seed}
      seedLocked={state.seedLocked}
      onSeedChange={(seed, locked) => onStateChange({ seed, seedLocked: locked })}
      lastSeed={lastSeed}
      // SDXL at 30 steps on a consumer card. Deliberately a rough number, shown
      // as an estimate rather than a promise.
      secondsPerCell={20}
      connected={connected}
      notConnectedNote={`Forge is not responding${onOpenBackend ? ' — open the Backend tab to start it' : ''}. The seed lab needs it running; nothing here reaches the internet.`}
      runCell={runCell}
      onInterrupt={() => { void interruptForge(); }}
      presets={[
        { name: 'Find the sampler', note: 'Sweep samplers at your current CFG — the first thing worth pinning down on a new checkpoint.', xAxisId: 'sampler' },
        { name: 'Sampler × CFG', note: 'The classic two-axis sweep. Twelve images tells you more than twenty one-offs.', xAxisId: 'sampler', yAxisId: 'cfgScale' },
        { name: 'Where steps stop paying', note: 'Sweep steps alone. Quality plateaus, usually lower than you think — and every future generation gets faster.', xAxisId: 'steps' },
        ...(state.loras.length ? [{ name: 'Dial the LoRA', note: 'Sweep the first LoRA weight from off to heavy. Subtle to cartoonish is a narrow band.', xAxisId: 'loraWeight' }] : []),
        ...((catalog.models ?? []).length > 1 ? [{ name: 'Compare checkpoints', note: 'Identical noise into every model — the fairest comparison available.', xAxisId: 'checkpoint' }] : []),
      ]}
      tips={
        <GptTips
          title="How the Forge seed lab works"
          items={[
            <>A seed is the starting noise. Hold it still and change <strong>one</strong> thing, and any difference you see is caused by that thing — this is the only place in the app where that is possible, because no cloud provider gives you a stable seed.</>,
            <>Pick an <strong>X axis</strong> for a strip, add a <strong>Y axis</strong> for a grid. Start from one of the presets above if you are not sure — "Sampler × CFG" is the one most worth running once per checkpoint.</>,
            <>Every cell is a real generation that lands in the <strong>Gallery</strong> with its own settings and its grid position, so a result you like months from now still tells you how it was made.</>,
            <>It runs one image at a time because that is how your GPU works. A failed cell does not stop the run, and <strong>Stop</strong> interrupts Forge mid-image.</>,
            <>This costs nothing but time — the estimate above is rough, and the first cell of a run is slower while the checkpoint loads. Grids fill the archive fast, so keep an eye on the backup nag.</>,
          ]}
        />
      }
    />
  );
}

export { APP_VERSION };
