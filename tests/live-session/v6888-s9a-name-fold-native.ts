// v6.8.8.8 session 9A (C1, C3): the Swift nameFold and libraryNear (Senses/MusicLibrary.swift, compiled here WITHOUT
// LOCAI_MUSIC_LIBRARY so it is Foundation only) give what the JS twins (scripts/tai-native/music-library.mjs) give, on
// NAME_FOLD_CASES and on made-up names. Compiled and run once. No Swift toolchain: NOT RUN (never a pass).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { nameFold, NAME_FOLD_CASES, libraryNear } from '../../scripts/tai-native/music-library.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const ROOT = process.cwd();
const EXTRA = ['Beyoncé', 'İstanbul', 'ﬁve', 'Zoë Café', 'Ångström', '2 Chainz', '１２３', '７７ Sunset', 'The The', 'the  the beatles', "O’Brien's", 'Ünïcödé & Co.', 'Straße', 'ÀÉÎÕÜ', '日本語 ソング', 'Привет, Мир', '́ stray mark', 'AC/DC', '   '];
const NAMES = [...NAME_FOLD_CASES.map(([n]) => n as string), ...EXTRA, '', 'the'];
const LIBRARY = ['Dance Gavin Dance', 'Paper Lanterns', 'The Quiet Harbors', 'Abba', 'Quiet Harbor', 'Quiet Harbos', 'Beyoncé', 'Simon & Garfunkel', 'Moby Grape', 'Sigur Rós'];
const QUERIES = [
  'dance gavin dance', 'dance, gabin dance', 'paper lanters', 'papr lanterns', 'paper lantrns', 'papr lantrn', 'quiet harbors', 'quiet harbot',
  'abbe', 'aba', 'moby', 'beyonse', 'simon and garfunkle', 'sigur rosz', 'short trip', '', '!!!', 'the quiet harbours',
];

{
  const opts = { claim: undefined as never, id: 'v6888.s9a.name_fold_and_library_near_swift_equal_js', evidence: 'artifact' as const, sourceRef: 'Senses/MusicLibrary.swift nameFold / libraryNear vs scripts/tai-native/music-library.mjs (tests/support/name-fold/main.swift)' };
  const tool = findSwiftc();
  if (!tool) notRun(opts, swiftcMissingReason());
  else {
    const dir = mkdtempSync(join(tmpdir(), 'locai-name-fold-'));
    try {
      const exe = join(dir, 'name-fold');
      const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', exe, join(ROOT, 'tests/support/name-fold/main.swift'), join(ROOT, 'scripts/tai-native/Senses/MusicLibrary.swift')], { encoding: 'utf8', timeout: 600000 });
      const compiled = c.status === 0;
      const r = compiled ? spawnSync(exe, [], { encoding: 'utf8', timeout: 60000, input: JSON.stringify({ names: NAMES, library: LIBRARY, queries: QUERIES }) }) : null;
      proves({ ...opts, sourceRef: `${opts.sourceRef} compiled with ${tool.version}` }, () => {
        assert.equal(compiled, true, `compile failed: ${`${c.stdout}${c.stderr}`.slice(-3000)}`);
        assert.equal(r!.status, 0, `run failed: ${`${r!.stdout}${r!.stderr}`.slice(-2000)}`);
        const out = JSON.parse(r!.stdout.trim()) as { folds: string[]; near: (string | null)[] };
        assert.equal(out.folds.length, NAMES.length); assert.equal(out.near.length, QUERIES.length);
        NAMES.forEach((n, i) => assert.equal(out.folds[i], nameFold(n), `nameFold(${JSON.stringify(n)}): Swift ${JSON.stringify(out.folds[i])}, JS ${JSON.stringify(nameFold(n))}`));
        for (const [n, fold] of NAME_FOLD_CASES) assert.equal(out.folds[NAMES.indexOf(n as string)], fold, `Swift nameFold(${JSON.stringify(n)}) is the agreed ${JSON.stringify(fold)}`);
        QUERIES.forEach((q, i) => assert.equal(out.near[i], libraryNear(LIBRARY, q), `libraryNear(${JSON.stringify(q)}): Swift ${JSON.stringify(out.near[i])}, JS ${JSON.stringify(libraryNear(LIBRARY, q))}`));
        // The cases are not all null: the equality above would hold vacuously for a library that matches nothing.
        const hits = out.near.filter(x => x !== null);
        assert.ok(hits.includes('Dance Gavin Dance') && hits.includes('Paper Lanterns'), `near hits: ${JSON.stringify(out.near)}`);
        assert.equal(out.near[QUERIES.indexOf('abbe')], null, 'a 4-letter name is never fuzzy'); assert.equal(out.near[QUERIES.indexOf('quiet harbot')], null, 'a tie is null');
        assert.equal(out.near[QUERIES.indexOf('dance gavin dance')], null, 'an exact name is null');
        assert.equal(out.near[QUERIES.indexOf('papr lantrn')], null, 'three edits is never near');
      });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
}
finishEvidenceSuite('v6.8.8.8 s9A — nameFold and libraryNear: Swift equals JS');
