// ── scripts/tai-native/native-check.mjs (v6.8.5 M1) — `npm run tai:native-check` ──
//
// The one command the owner runs at each Mac loop. It builds the native apps when their sources changed (or always
// with --rebuild), launches both through LaunchServices, runs hello and capabilities, pings each app, checks that a
// killed LocAI Senses is restarted by the supervisor, starts LocAI Vault and saves and removes a made-up key, and asks LocAI Voice which microphone permission it holds
// under its OWN identity. It never opens the microphone, camera or calendar.
//
// Everything lands in .locai/native/report.json (the file the owner uploads): compiler output, versions, signing,
// readiness, timings and permission states. No tokens, transcripts or personal content; the home folder reads "~".
//
//   npm run tai:native-check                 build if needed, then check
//   npm run tai:native-check -- --rebuild    force a rebuild first (loop A: "permissions survive a rebuild")
//   node scripts/tai-native/native-check.mjs --fixture   the same steps against the fixture broker (no Mac)
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNative, writeReportSection } from './build.mjs';
import { createNativeSupervisor } from './supervisor.mjs';
import { createVaultClient } from './vault-client.mjs';

export async function runNativeCheck({ selfRoot, fixture = false, rebuild = false, platform = process.platform, log = () => {}, supervisorOptions = {} } = {}) {
  const started = Date.now();
  const steps = [];
  const step = async (name, fn) => {
    const t = Date.now();
    try { const detail = await fn(); steps.push({ name, ok: true, ms: Date.now() - t, detail: detail ?? null }); log(`  ✓ ${name}`); return detail; }
    catch (e) { steps.push({ name, ok: false, ms: Date.now() - t, code: e?.code ?? null, error: String(e?.message ?? e).slice(0, 600) }); log(`  ✗ ${name}: ${e?.message ?? e}`); return null; }
  };
  const report = { at: new Date().toISOString(), mode: fixture ? 'fixture' : 'native', rebuild, steps, apps: {} };

  if (!fixture) {
    const build = await step(rebuild ? 'build (forced rebuild)' : 'build (only if sources changed)', async () => {
      const r = await buildNative({ selfRoot, force: rebuild, platform });
      if (!r.ok) throw Object.assign(new Error(r.reason ?? Object.entries(r.apps).filter(([, a]) => !a.built).map(([n, a]) => `${n}: ${a.error}`).join('; ')), { code: 'build-failed' });
      return { signing: r.toolchain.signing, warnings: r.warnings ?? [], platform: { macOSBuild: r.toolchain.macOS?.build ?? 'Unknown', sdkVersion: r.toolchain.sdkVersion, swiftVersion: r.toolchain.swiftVersion },
        apps: Object.fromEntries(Object.entries(r.apps).map(([n, a]) => [n, { built: a.built, skipped: !!a.skipped, ms: a.ms ?? 0, ...(a.rebuildReason ? { rebuildReason: a.rebuildReason } : {}), ...(a.sdkFlags?.length ? { sdkFlags: a.sdkFlags } : {}) }])) };
    });
    if (!build) { report.verdict = 'FAIL — the native apps did not build. Upload this report.'; report.totalMs = Date.now() - started; writeReportSection(selfRoot, 'check', report); return report; }
    report.signing = build.signing;
    report.platform = build.platform; report.buildApps = build.apps;
    if (build.warnings?.length) report.warnings = build.warnings;   // v6.8.6 Gate G: OS/SDK upgrade → permissions may be asked again
  }

  const supervisor = createNativeSupervisor({ selfRoot, mode: fixture ? 'fixture' : 'native', platform, log: (m) => log(`    ${m}`), ...supervisorOptions });
  const voiceEvents = [];
  supervisor.onEvent((e) => { if (e.app === 'voice') voiceEvents.push(e.event); });
  try {
    for (const app of ['voice', 'senses']) {
      const launchedAt = Date.now();
      const s = await step(`${app}: launch, hello and capabilities`, async () => {
        const st = await supervisor.ensure(app);
        return { coldStartMs: Date.now() - launchedAt, bundle: st.hello?.build?.bundle ?? null, build: st.hello?.build?.id ?? null, os: st.hello?.os ?? null, modules: (st.manifest ?? []).map(m => ({ id: m.id, version: m.version, readiness: m.readiness, permission: m.permission ?? null, operations: m.operations ?? [] })) };
      });
      report.apps[app] = { launch: s };
      if (!s) continue;
      report.apps[app].ping = await step(`${app}: ping round trip (warm)`, async () => {
        const times = [];
        for (let i = 0; i < 5; i++) { const t = Date.now(); const r = await supervisor.invoke(app, 'system', 'ping', {}, { deadlineMs: 3000 }); times.push(Date.now() - t); if (!r.receipt?.resultClass) throw new Error('ping returned no receipt'); }
        times.sort((a, b) => a - b);
        return { n: times.length, p50Ms: times[2], maxMs: times[4] };
      });
    }
    if (report.apps.voice?.launch) {
      report.apps.voice.identity = await step('voice: microphone permission held by LocAI Voice (no recording)', async () => {
        voiceEvents.length = 0;
        await supervisor.invoke('voice', 'voice', 'hello', {}, { deadlineMs: 5000 });
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline && !voiceEvents.some(e => e.type === 'ready')) await new Promise(r => setTimeout(r, 50));
        const ready = voiceEvents.find(e => e.type === 'ready');
        if (!ready) throw new Error('LocAI Voice did not answer hello within 5 s.');
        return { identity: ready.identity ?? null, microphone: ready.microphone, transcriberAvailable: ready.transcriberAvailable, installedLocales: ready.installedLocales ?? [] };
      });
    }
    if (report.apps.senses?.launch) {
      report.restart = await step('senses: killed on purpose, supervisor restarts it', async () => {
        const before = supervisor.status().apps.senses.pid, killedAt = Date.now();
        if (!supervisor.killForTest('senses')) throw new Error('Could not signal LocAI Senses.');
        while (Date.now() - killedAt < 35000) {
          await new Promise(r => setTimeout(r, 100));
          const s = supervisor.status().apps.senses;
          if (s.state === 'ready' && s.pid !== before) return { restartedInMs: Date.now() - killedAt, restarts: s.restarts };
          if (s.state === 'failed') throw new Error(s.lastError ?? 'supervisor gave up');
        }
        throw new Error('No restart within 35 s.');
      });
      report.cancel = await step('senses: cancel reaches the app', async () => {
        const ac = new AbortController(), t = Date.now();
        const p = supervisor.invoke('senses', 'system', 'wait', { ms: 3000 }, { signal: ac.signal });
        setTimeout(() => ac.abort(), 30);
        try { await p; throw new Error('wait finished instead of cancelling'); } catch (e) { if (e.code !== 'cancelled') throw e; }
        return { cancelledAfterMs: Date.now() - t };
      });
      // v6.8.5 loop B: Apple's on-device model as LocAI Senses sees it. "Not available" is reported, not failed:
      // Apple Intelligence can be off on a Mac whose apps built and run correctly.
      report.appleModel = await step('senses: Apple model readiness', async () => {
        const r = await supervisor.invoke('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000 });
        return { state: r.result.state, detail: r.result.detail, osBuild: r.result.osBuild ?? null, ms: r.receipt?.ms ?? null };
      });
    }
    /* v6.8.8.13 s1 (A1): LocAI Vault starts on its own pipes, and a made-up key goes into this Mac's Keychain and out again, for a
       provider that has none saved. No provider is called, and a key of his is never touched. */
    const vault = createVaultClient({ selfRoot, mode: fixture ? 'fixture' : 'native', platform, log: (m) => log(`    ${m}`) });
    try {
      report.apps.vault = { launch: await step('vault: launch, hello and capabilities', async () => { const { hello, manifest } = await vault.start(); return { bundle: hello.build?.bundle ?? null, os: hello.os, modules: manifest.map(m => ({ id: m.id, version: m.version, readiness: m.readiness, operations: m.operations ?? [] })) }; }) };
      if (report.apps.vault.launch) report.apps.vault.keychain = await step('vault: a made-up key saved in the Keychain and removed', async () => {
        const { signingMode, providers } = await vault.status(), saved = Object.values(providers).filter(p => p.configured).length;
        const free = Object.keys(providers).find(id => !providers[id].configured);
        if (!free) return { signingMode, saved, tried: false };
        const made = `made-up-${randomBytes(12).toString('hex')}`;
        try {
          const kept = await vault.set(free, made), after = (await vault.status()).providers[free];
          if (!kept.configured || !after.configured || after.last4 !== made.slice(-4)) throw new Error('The Keychain did not keep the made-up key.');
        } finally { await vault.remove(free); }
        if ((await vault.status()).providers[free].configured) throw new Error('The made-up key is still in the Keychain.');
        return { signingMode, saved, tried: true };
      });
    } finally { await vault.stop(); }
    report.receipts = supervisor.receipts().slice(-12).map(r => ({ app: r.app, module: r.module, op: r.op, ms: r.ms, resultClass: r.resultClass, osBuild: r.osBuild }));
  } finally {
    await supervisor.shutdown();
  }
  report.totalMs = Date.now() - started;
  const failed = steps.filter(s => !s.ok);
  report.verdict = failed.length ? `FAIL — ${failed.length} step(s) failed: ${failed.map(s => s.name).join('; ')}` : 'PASS — every native check step passed';
  writeReportSection(selfRoot, 'check', report);
  return report;
}

if (process.argv[1] && /[\\/]tai-native[\\/]native-check\.mjs$/.test(process.argv[1])) {
  const selfRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const fixture = process.argv.includes('--fixture');
  console.log(`LocAI native check${fixture ? ' (fixture)' : ''}…`);
  const r = await runNativeCheck({ selfRoot, fixture, rebuild: process.argv.includes('--rebuild'), log: (m) => console.log(m) });
  console.log(`\n${r.verdict}`);
  if (r.apps.voice?.identity) console.log(`LocAI Voice microphone permission: ${r.apps.voice.identity.microphone}`);
  if (r.appleModel) console.log(`Apple model (Apple Intelligence): ${r.appleModel.state} — ${r.appleModel.detail}`);
  if (r.signing) console.log(`Signing: ${r.signing.identity}. ${r.signing.note}`);
  console.log(`Report updated ${new Date().toLocaleString()}: ${join(selfRoot, '.locai', 'native', 'report.json')}`);
  console.log('Upload that file to the session. To open its folder in Finder: open .locai/native');
  process.exit(r.verdict.startsWith('PASS') ? 0 : 1);
}
