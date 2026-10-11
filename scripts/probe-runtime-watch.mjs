// Deterministic Gate D probe: load the real project Vite configuration and
// compare one runtime-owned staging write with one real source write.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = process.cwd();
const nonce = `${process.pid}-${Date.now()}`;
const runtimeDir = join(root, '.locai', 'gate-d-watch', nonce);
const runtimeProbe = join(runtimeDir, 'staged.ts');
const sourceProbe = join(root, 'src', `gate-d-watch-${nonce}.ts`);
mkdirSync(runtimeDir, { recursive: true });

const server = await createServer({ root, logLevel: 'silent', server: { middlewareMode: true } });
const seen = [];
server.watcher.on('all', (event, path) => {
  if (path === runtimeProbe || path === sourceProbe) seen.push({ event, path });
});

try {
  await new Promise(resolve => setTimeout(resolve, 400));
  writeFileSync(runtimeProbe, 'export const staged = true;\n');
  writeFileSync(sourceProbe, 'export const source = true;\n');
  await new Promise(resolve => setTimeout(resolve, 1_200));
  const result = {
    runtimeSeen: seen.some(item => item.path === runtimeProbe),
    sourceSeen: seen.some(item => item.path === sourceProbe),
    seen: seen.map(item => ({ ...item, path: item.path.replace(root, '<root>') })),
  };
  console.log(JSON.stringify(result));
  if (result.runtimeSeen || !result.sourceSeen) process.exitCode = 1;
} finally {
  await server.close();
  rmSync(sourceProbe, { force: true });
  rmSync(runtimeDir, { recursive: true, force: true });
}
