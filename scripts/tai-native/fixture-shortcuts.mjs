#!/usr/bin/env node
// ── scripts/tai-native/fixture-shortcuts.mjs (v6.8.6 Gate A) — a stand-in for Apple's `shortcuts` command ──
//
// Speaks the subset of `shortcuts` that LocAI uses (VERIFY on the owner's Mac against the real tool):
//   shortcuts list [--folders | --folder-name <f> | -f <f>]
//   shortcuts run <name> [-i <input file>] [-o <output file>]
//   shortcuts view <name>
// Used by the Linux simulation of ShortcutsRunner.swift (shortcuts-sim.mjs) and by the fixture broker's shortcuts twin.
// Deterministic; no Apple Intelligence, no network, no owner content. Behaviour is chosen by the shortcut name (the
// `sim-*` names) or, for the two reserved lane shortcuts, by LOCAI_FAKE_SHORTCUTS_LANE (ok | slow | fail | empty | hang).
//
//   LOCAI_FAKE_SHORTCUTS_NO_FOLDER=1   there is no "TAI" folder
//   LOCAI_FAKE_SHORTCUTS_EXTRA=a,b     more shortcut names in the TAI folder
//   LOCAI_FAKE_SHORTCUTS_SLOW_MS=n     how long the slow modes take (default 3000)
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const env = process.env;
const SLOW_MS = Number(env.LOCAI_FAKE_SHORTCUTS_SLOW_MS) || 3000;
const FOLDER = 'TAI';
const RESERVED = ['TAI Cloud', 'TAI ChatGPT', 'TAI Cloud Pro'];   // v6.8.8.7 s2 (Gate D1): the third lane shortcut
const OWNER = ['Summarize Clipboard', 'Morning Brief', 'Log Water', 'Set Focus (iPhone)'];
const SIM = ['sim-rtf', 'sim-ok', 'sim-ok-slow', 'sim-empty', 'sim-no-output', 'sim-nonzero', 'sim-hang', 'sim-stubborn', 'sim-non-text', 'sim-non-utf8', 'sim-stderr-flood', 'sim-echo'];
const extra = String(env.LOCAI_FAKE_SHORTCUTS_EXTRA ?? '').split(',').map(s => s.trim()).filter(Boolean);
/* v6.8.6.1: the owner-built "TAI Save to Notes" (Receive Text → Create Note → Stop and Output "Saved"), present only when
   LOCAI_FAKE_SHORTCUTS_NOTES=1 so the missing state is the default. */
if (env.LOCAI_FAKE_SHORTCUTS_NOTES === '1') extra.push('TAI Save to Notes');
/* v6.8.6.2: the owner-built verifier "TAI Read Note" (Find Notes where Name contains the input, newest first → Get Body).
   The fixture keeps the last saved note in a temp file so a save can be read back; LOCAI_FAKE_SHORTCUTS_NOTES_LOST=1
   makes saves vanish (the unverified path). */
if (env.LOCAI_FAKE_SHORTCUTS_READ_NOTE === '1') extra.push('TAI Read Note');
const NOTES_FILE = join(tmpdir(), `locai-fake-notes-${env.LOCAI_FAKE_SHORTCUTS_NOTES_KEY ?? 'default'}.txt`);
const inFolder = () => env.LOCAI_FAKE_SHORTCUTS_NO_FOLDER === '1' ? null : [...RESERVED, ...OWNER, ...extra];
const all = () => [...(inFolder() ?? []), ...SIM, 'Other Shortcut'];
const flag = (...names) => { for (const n of names) { const i = argv.indexOf(n); if (i !== -1) return argv[i + 1]; } return undefined; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const hang = () => new Promise(() => { setInterval(() => {}, 1 << 30); });
const fail = (msg, code = 1) => { process.stderr.write(msg + '\n'); process.exit(code); };
const out = (bytes) => { const o = flag('-o', '--output-path'); if (o) writeFileSync(o, bytes); else process.stdout.write(bytes); };

/* The shape of a real macOS 26.5.2 "Use Model" answer written by `shortcuts run -o` (owner-Mac round 2, 2026-10-27). */
export const macRtf = (body) => `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2870\n\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica;}\n{\\colortbl;\\red255\\green255\\blue255;}\n{\\*\\expandedcolortbl;;}\n\\pard\\tx560\\tx1120\\tx1680\\tx2240\\tx2800\\tx3360\\tx3920\\tx4480\\tx5040\\tx5600\\tx6160\\tx6720\\pardirnatural\\partightenfactor0\n\n\\f0\\fs24 \\cf0 ${body}}`;

async function run(name) {
  if (!all().includes(name)) fail(`Error: The operation couldn’t be completed. Couldn’t find shortcut “${name}”.`);
  const i = flag('-i', '--input-path');
  const input = i ? readFileSync(i, 'utf8') : '';
  if (RESERVED.includes(name)) {
    const mode = env.LOCAI_FAKE_SHORTCUTS_LANE ?? 'ok';
    if (mode === 'hang') return hang();
    if (mode === 'slow') await sleep(SLOW_MS);
    if (mode === 'fail') fail('Error: Use Model failed. The request could not be completed (fixture).');
    if (mode === 'empty') return out('');
    const wrap = (t) => (mode === 'rtf' ? macRtf(t) : t);
    if (/Reply with exactly: PCC test complete\./.test(input)) return out(wrap('PCC test complete.'));
    const lane = name === 'TAI Cloud' ? 'Apple Cloud' : 'MacGPT';
    return out(wrap(`Fixture answer from ${lane}. I read ${input.length} characters. This is deterministic test text, not a model.`));
  }
  switch (name) {
    case 'TAI Save to Notes': if (!input.trim()) fail('Error: No input (the shortcut stops and responds).'); if (env.LOCAI_FAKE_SHORTCUTS_NOTES_LOST !== '1') writeFileSync(NOTES_FILE, input); return out('Saved');
    case 'TAI Read Note': { if (!input.trim()) fail('Error: No input (the shortcut stops and responds).'); let body = ''; try { body = readFileSync(NOTES_FILE, 'utf8'); } catch { /* none saved */ }
      const title = body.split('\n')[0] ?? ''; return out(title.toLowerCase().includes(input.trim().toLowerCase()) ? body : ''); }
    case 'sim-rtf': return out(macRtf(`Caf\\'e9 \\u8217?s \\{ok\\}\\\n${input}`));
    case 'sim-ok': return out(`ok:${input.length}`);
    case 'sim-echo': return out(input);
    case 'sim-ok-slow': await sleep(SLOW_MS); return out('slow ok');
    case 'sim-empty': return out('');
    case 'sim-no-output': return;
    case 'sim-nonzero': case 'Set Focus (iPhone)': fail('Error: The action “Set Focus” could not run because it is not supported on this Mac.', 1); return;
    case 'sim-hang': return hang();
    case 'sim-stubborn': process.on('SIGTERM', () => {}); return hang();
    case 'sim-non-text': return out(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]));
    case 'sim-non-utf8': return out(Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x20, 0xff, 0xfe, 0x21]));
    case 'sim-stderr-flood': process.stderr.write(`Authorization: Bearer sk-fixture-secret-0123456789abcdef ${'x'.repeat(20000)}\n`); process.exit(3); return;
    default: return out(`Fixture output from ${name}. ${input ? `Input: ${input.slice(0, 80)}` : 'No input.'}`);
  }
}

const [cmd, ...rest] = argv;
if (cmd === 'list') {
  if (argv.includes('--folders')) { if (inFolder()) process.stdout.write(`${FOLDER}\nStarter Shortcuts\n`); else process.stdout.write('Starter Shortcuts\n'); process.exit(0); }
  const f = flag('--folder-name', '-f');
  // v6.8.6.6 Gate 4b: --show-identifiers prints "Name (UUID)"; LOCAI_FAKE_SHORTCUTS_REPLACED=<name> gives that name a new
  // identifier (the shortcut was deleted and made again under the same name).
  const idOf = (n) => { const h = createHash('sha256').update(`${n}${process.env.LOCAI_FAKE_SHORTCUTS_REPLACED === n ? '#2' : ''}`).digest('hex').toUpperCase(); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
  if (f !== undefined) { if (f !== FOLDER || !inFolder()) fail(`Error: Couldn’t find folder “${f}”.`); process.stdout.write(inFolder().map(n => argv.includes('--show-identifiers') ? `${n} (${idOf(n)})` : n).join('\n') + '\n'); process.exit(0); }
  process.stdout.write(all().join('\n') + '\n');
} else if (cmd === 'run' && rest[0]) {
  await run(rest[0]);
} else if (cmd === 'view' && rest[0]) {
  if (!all().includes(rest[0])) fail(`Error: Couldn’t find shortcut “${rest[0]}”.`);
} else fail('Usage: shortcuts <list|run|view> …', 64);
