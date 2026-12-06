// ── scripts/tai-standing/macSense.mjs (v6.8.7.4 Gate 5, D5) — TAI knows his Mac, read only ──
//
// One reading of how this Mac is doing: the apps using the most memory and the most processor (by name), memory pressure,
// swap in use, free disk, power and battery, and heat. Public means only and no `sudo`:
//   · apps:     `ps -A -o pid=,rss=,%cpu=,comm=` (every process's resident memory, recent processor share and program path),
//               grouped by the app bundle a program belongs to ("Google Chrome Helper (Renderer)" counts as Google Chrome);
//   · swap:     `sysctl vm.swapusage`;
//   · disk:     statfs of the home folder's volume (free to this user);
//   · power:    `pmset -g batt`;
//   · pressure, heat, low-power mode: the health sampler (a running LocAI app reports them; tai-native/health.mjs).
// It stays on this Mac and never goes to any cloud. With "Let TAI see which apps are running" off, no app is named: the
// reading keeps the numbers and says the names are hidden. Nothing here changes anything (house rule 6).
import { execFile as nodeExecFile } from 'node:child_process';
import { statfs as nodeStatfs } from 'node:fs';
import { homedir } from 'node:os';

export const TOP_N = 5;
/** LocAI's own parts and the Finder: never offered for quitting (D5), and marked in the reading. */
export const PROTECTED_APPS = Object.freeze(['Finder', 'LocAI Voice', 'LocAI Senses', 'LocAI Browser', 'LocAI', 'loginwindow', 'Dock', 'SystemUIServer', 'WindowServer']);

const run = (execFile, cmd, args) => new Promise((resolve) => {
  try { execFile(cmd, args, { timeout: 4000, maxBuffer: 4 << 20 }, (err, stdout) => resolve(err ? '' : String(stdout ?? ''))); } catch { resolve(''); }
});

/** The app a program belongs to: the outermost `.app` bundle in its path, else the program's own name. */
export function appNameOf(path) {
  const p = String(path ?? '').trim();
  const m = /(?:^|\/)([^/]+)\.app(?:\/|$)/.exec(p);
  if (m) return m[1];
  const base = p.split('/').filter(Boolean).pop() ?? '';
  return base.slice(0, 80) || 'unknown';
}

/** `ps -A -o pid=,rss=,%cpu=,comm=` → rows (rss in KB on macOS). */
export function parsePsApps(text) {
  const rows = [];
  for (const line of String(text ?? '').split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(.+?)\s*$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), rssBytes: Number(m[2]) * 1024, cpu: Number(m[3]), app: appNameOf(m[4]) });
  }
  return rows;
}

/** Rows grouped by app: total resident memory and processor share, how many processes, whether it is protected.
 *  v6.8.8.6 2B (Gate A2 item 6): `hostApps`, the browser LocAI's own page runs in (the page names it), is marked `host`
 *  and protected: it is never offered for quitting ("Quit Google Chrome to free some memory?" was offered while LocAI ran
 *  in Chrome). */
export function groupApps(rows, { ownPids = [], hostApps = [] } = {}) {
  const own = new Set(ownPids), by = new Map(), host = new Set(hostApps);
  for (const r of rows) {
    const name = own.has(r.pid) ? (r.app.startsWith('LocAI') ? r.app : 'LocAI') : r.app;
    const g = by.get(name) ?? { name, bytes: 0, cpu: 0, processes: 0, ours: false };
    g.bytes += r.rssBytes; g.cpu += r.cpu; g.processes++; g.ours ||= own.has(r.pid) || name.startsWith('LocAI');
    by.set(name, g);
  }
  return [...by.values()].map((g) => ({ ...g, cpu: Math.round(g.cpu * 10) / 10, ...(host.has(g.name) ? { host: true } : {}), protected: g.ours || host.has(g.name) || PROTECTED_APPS.includes(g.name) }));
}
/** The host names a page may send: an app's name, at most 8, each at most 40 characters of letters, digits and spaces. Pure. */
export function cleanHostApps(list) {
  return [...new Set((Array.isArray(list) ? list : []).map((s) => String(s ?? '').trim()).filter((s) => /^[A-Za-z0-9 .-]{1,40}$/.test(s)))].slice(0, 8);
}

const SIZE = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };
const bytesOf = (n, unit) => Math.round(Number(n) * (SIZE[String(unit ?? 'B').toUpperCase()] ?? 1));
/** `sysctl vm.swapusage` → { totalBytes, usedBytes } or null. */
export function parseSwap(text) {
  const t = /total\s*=\s*([\d.]+)([BKMGT])/i.exec(String(text ?? '')), u = /used\s*=\s*([\d.]+)([BKMGT])/i.exec(String(text ?? ''));
  return t && u ? { totalBytes: bytesOf(t[1], t[2]), usedBytes: bytesOf(u[1], u[2]) } : null;
}
/** `pmset -g batt` → { source: 'ac' | 'battery' | 'unknown', batteryPercent: number | null, charging: boolean | null }. */
export function parsePower(text) {
  const s = String(text ?? '');
  const source = /'AC Power'/i.test(s) ? 'ac' : /'Battery Power'/i.test(s) ? 'battery' : 'unknown';
  const b = /(\d{1,3})%;\s*([a-z ]+);/i.exec(s);
  return { source, batteryPercent: b ? Math.min(100, Number(b[1])) : null, charging: b ? /^(charging|charged|finishing charge)/i.test(b[2].trim()) : null };
}

/** One reading. `health`: the launcher's health sampler (pressure, heat, low power, available memory). */
export async function readMacSense({ seeApps = true, health = null, ownPids = [], hostApps = [], execFile = nodeExecFile, statfs = nodeStatfs, platform = process.platform, now = () => Date.now() } = {}) {
  const began = now();
  const [ps, swapText, battText, sample, disk] = await Promise.all([
    run(execFile, 'ps', ['-A', '-o', 'pid=,rss=,%cpu=,comm=']),
    platform === 'darwin' ? run(execFile, 'sysctl', ['vm.swapusage']) : Promise.resolve(''),
    platform === 'darwin' ? run(execFile, 'pmset', ['-g', 'batt']) : Promise.resolve(''),
    health?.sample ? health.sample().catch(() => null) : Promise.resolve(null),
    new Promise((resolve) => { try { statfs(homedir(), (err, s) => resolve(err || !s ? null : Number(s.bavail) * Number(s.bsize))); } catch { resolve(null); } }),
  ]);
  const apps = groupApps(parsePsApps(ps), { ownPids, hostApps: cleanHostApps(hostApps) });
  const name = (a) => (seeApps ? { name: a.name } : {});
  const topByMemory = [...apps].sort((a, b) => b.bytes - a.bytes).slice(0, TOP_N).map((a) => ({ ...name(a), bytes: a.bytes, processes: a.processes, ours: a.ours, ...(a.host ? { host: true } : {}), protected: a.protected }));
  const topByCpu = [...apps].sort((a, b) => b.cpu - a.cpu).slice(0, TOP_N).map((a) => ({ ...name(a), percent: a.cpu, processes: a.processes, ours: a.ours, ...(a.host ? { host: true } : {}), protected: a.protected }));
  const swap = parseSwap(swapText), power = parsePower(battText);
  return {
    at: now(), ms: now() - began, seeApps,
    memoryPressure: sample?.memoryPressure ?? 'unknown', thermalState: sample?.thermalState ?? 'unknown', lowPowerMode: sample?.lowPowerMode ?? null,
    totalMemBytes: sample?.totalMemBytes ?? null, availableMemBytes: sample?.availableMemBytes ?? null,
    swapUsedBytes: swap?.usedBytes ?? null, swapTotalBytes: swap?.totalBytes ?? null,
    freeDiskBytes: Number.isFinite(disk) ? disk : null,
    power, appsCounted: apps.length, topByMemory, topByCpu,
    ...(seeApps ? {} : { appsHidden: 'Let TIA see which apps are running is off: no app is named.' }),
  };
}

const gb = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
/** What a brain is told for "why is my Mac slow?": the reading as plain lines, and how to use it. Numbers and app names only. */
export function macSenseText(r) {
  const lines = [`This Mac right now (read just now, on this Mac):`,
    `- memory pressure: ${r.memoryPressure}${r.availableMemBytes != null && r.totalMemBytes ? ` (${gb(r.availableMemBytes)} of ${gb(r.totalMemBytes)} available)` : ''}`,
    `- swap in use: ${r.swapUsedBytes != null ? gb(r.swapUsedBytes) : 'not measured'}`,
    `- free disk: ${r.freeDiskBytes != null ? gb(r.freeDiskBytes) : 'not measured'}`,
    `- power: ${r.power.source === 'ac' ? 'plugged in' : r.power.source === 'battery' ? 'on battery' : 'not measured'}${r.power.batteryPercent != null ? `, battery ${r.power.batteryPercent}%` : ''}${r.lowPowerMode ? ', Low Power Mode on' : ''}`,
    `- heat: ${r.thermalState}`];
  if (r.seeApps) {
    lines.push(`- using the most memory: ${r.topByMemory.map((a) => `${a.name}${a.ours ? ' (part of LocAI)' : a.host ? ' (LocAI runs in it)' : ''} ${gb(a.bytes)}`).join('; ') || 'not measured'}`);
    lines.push(`- using the most processor: ${r.topByCpu.map((a) => `${a.name}${a.ours ? ' (part of LocAI)' : a.host ? ' (LocAI runs in it)' : ''} ${a.percent}%`).join('; ') || 'not measured'}`);
  } else lines.push('- app names: hidden (the owner turned off "Let TIA see which apps are running").');
  return lines.join('\n');
}
