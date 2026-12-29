// The film's own frames, notes and rules, from LocAI's TypeScript: node film-golden.mjs <out> (LOCAI_ROOT: a tree with v6.9's src/pocket/firstLight.ts)
import { createRequire } from 'node:module'; import { writeFileSync, mkdtempSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { pathToFileURL } from 'node:url';
const root = process.env.LOCAI_ROOT ?? join(import.meta.dirname, '../..'), { build } = createRequire(join(root, 'package.json'))('esbuild'), dir = mkdtempSync(join(tmpdir(), 'film-'));
await build({ stdin: { contents: `export * from './src/pocket/firstLight.ts'; export { samplesOf } from './src/pocket/firstLightSound.ts'; export { buildTaiGraph } from './src/components/tai/taiModel.ts'; export { LOOKS, ALTITUDE } from './src/pocket/tiaBody.ts';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'f.mjs'), logLevel: 'error' });
const m = await import(pathToFileURL(join(dir, 'f.mjs')).href), W = 440, H = 956, G = m.buildTaiGraph(240, 130);
const take = m.createTake({ graph: G, size: () => ({ W, H }), own: () => ({ look: m.LOOKS.rest, mix: .3, now: m.ALTITUDE.now(W, H), at: m.ALTITUDE.now(W, H) }) });
const tell = ({ frame: f, bars }) => {
  const nodes = [0, 7, 101, 239].flatMap(i => { const v = [G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2], 1, 0]; f.node?.(i, v); return v; }), colors = [0, 7, 101, 239].flatMap(i => f.color ? [...f.color(i, [.2, .5, .8])] : [.2, .5, .8]), edges = [[0, 3], [7, 20], [100, 140]].map(([a, b]) => f.edge ? f.edge(0, a, b) : 1);
  let dots = 0, lines = 0, sum = 0; f.extra?.((x, y, s, c, a) => { dots++; sum += (x + y + s) * a + c[0]; }, (a, b, c, al) => { lines++; sum += (a[0] + b[1]) * al + c[2]; }, f, 1);
  return [f.x, f.y, f.r, f.yaw, ...f.look.tint, f.look.energy, f.look.beam, f.look.width, f.look.osc, f.look.breath / 1000, f.level, f.hot, +f.life, f.mix, f.floor, f.net, f.size, f.core, f.body, f.eye, f.dust, f.night, f.hole, f.clock, f.tilt, f.roll, f.pull, bars.on, bars.x, bars.y, bars.width, ...bars.lit, ...nodes, ...colors, ...edges, dots, lines, sum / 1000];
};
const frames = []; for (let T = 0; T <= 12.4; T += .137) frames.push({ kind: 'at', T, held: 0, v: tell(take.at(T, 0)) });
for (const held of [.5, 2.3, 5.9]) frames.push({ kind: 'at', T: 1.2, held, v: tell(take.at(1.2, held)) });
for (let L = 0; L < 5; L += .31) frames.push({ kind: 'alone', T: L, from: 1.2, held: 6, v: tell(take.alone(L, 1.2, 6)) });
for (const t0 of [.7, 2.4, 6.1, 8.4]) for (const K of [0, .2, .5, .8, .95]) frames.push({ kind: 'skip', T: K, from: t0, held: 0, v: tell(take.skipping(K, () => take.at(t0, 0))) });
const score = s => s.map(([at, kind, ...a]) => [at, kind, ...a.map(x => typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x)]);
writeFileSync(process.argv[2], JSON.stringify({ frames, score: score(m.SCORE), hushed: score(m.HUSHED), recordings: [...m.samplesOf(...m.SCORES), 'voice'].sort(), signal: m.NO_SIGNAL, silent: [.1, .5, 1.2, 2.4, 3.3, 3.5].map(m2 => m2) }));
