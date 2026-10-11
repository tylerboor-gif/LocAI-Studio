// v6.8.3.2 Gate A — loaded with `node --import` ahead of a bundled test. On exit
// (including process.exit) it writes the child's own CPU/memory usage for the
// runner's timing receipt. A signal kill writes nothing; the runner reports
// that as a signal, never as a measurement.
import { writeFileSync } from 'node:fs';
const target = process.env.LOCAI_TEST_RUSAGE_FILE;
if (target) process.on('exit', (code) => {
  try {
    const u = process.resourceUsage();
    writeFileSync(target, JSON.stringify({ code, userCpuMs: Math.round(u.userCPUTime / 1000), systemCpuMs: Math.round(u.systemCPUTime / 1000), maxRssKb: u.maxRSS }));
  } catch { /* measurement is best-effort; the verdict comes from the exit status */ }
});
