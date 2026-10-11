// v6.6.6.9 reissue B1 — the Odd Meter benchmark's semantics (moved out of generic Hub code).
import { registerBenchmarkAdapter } from '../benchmarkAdapters';
import { checkOddMeterBenchmark } from '../artifactChecks';
import { benchmarkById } from '../../data/benchmarks';

registerBenchmarkAdapter({
  id: 'odd-meter',
  producerRule: 'deepest-writer',
  producerMatch: /index\.html|app\.js|visuali[sz]er|metronome|implement|build|interactive|behaviou?r/i,
  producerChecks: () => (benchmarkById('odd-meter')?.producer?.checks ?? []).map(c => ({ ...c })),
  verifyInteractive: files => checkOddMeterBenchmark(files),
  artifactTitle: 'Odd Meter Visualizer',
});
