// Final v6.6.6.2 presentation-only correction. No browser, network or provider.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
const css = readFileSync('src/styles/16-hub.css', 'utf8');

/* v6.6.6.4 Gate B — the owner replaced the stacked sticky header (title row +
   spend line + full-width stage row) with ONE Mission Control composition:
   identity + a single state chip + compact stages beside the heading, the
   scoreboard beneath; the sticky row now holds only actions, on the backdrop. */
const composeStart = ui.indexOf('<div className="mc-compose" data-mission-compose>');
const composeEnd = ui.indexOf('</div>\n  ) : null, active);', composeStart);
assert.ok(composeStart >= 0 && composeEnd > composeStart, 'Mission Control needs one identity composition');
const compose = ui.slice(composeStart, composeEnd);
assert.match(compose, /data-job-title-status/);
assert.match(compose, /<input className="mc-job-title" value=\{job\.name\}/);
assert.equal((compose.match(/<MissionStateChip /g) ?? []).length, 1, 'job state should appear once');
assert.match(compose, /data-job-progress><StageStrip compact/);
assert.match(compose, /<Scoreboard job=\{job\} running=\{running\} \/>/, 'the scoreboard is kept beneath identity');
const stickyStart = ui.indexOf('<div className="hub-job-sticky hub-actions-bar"');
const stickyEnd = ui.indexOf('<ApprovalTray', stickyStart);
assert.ok(stickyStart >= 0 && stickyEnd > stickyStart);
const sticky = ui.slice(stickyStart, stickyEnd);
assert.doesNotMatch(sticky, /hub-title|hub-sticky-spend|<StageStrip/, 'no title, spend or stage rows remain in the sticky bar');
assert.doesNotMatch(ui, /Lead planning…/, 'no full-width planning slab');

const scoreStart = ui.indexOf('function Scoreboard');
const scoreEnd = ui.indexOf('// ── Composer', scoreStart);
assert.doesNotMatch(ui.slice(scoreStart, scoreEnd), /hub-score-state|deriveJobPhase/, 'job status belongs to Mission Control, not the global topbar scoreboard');

const boardStart = ui.indexOf('function Board(');
const boardEnd = ui.indexOf('// ── Task card', boardStart);
const board = ui.slice(boardStart, boardEnd > boardStart ? boardEnd : undefined);
const sideStart = board.indexOf('<aside className="hub-side">');
const outputs = board.search(/<JobOutputs job=\{job\}[^>]*\/>/);
assert.ok(sideStart >= 0 && outputs > sideStart, 'Outputs must mount inside the right-side job rail');
assert.equal((ui.match(/<JobOutputs job=\{job\}[^>]*\/>/g) ?? []).length, 1, 'Outputs must not also remain as a full-width Board strip');

const outputComponent = ui.slice(ui.indexOf('function JobOutputs'), ui.indexOf('// ── Stage strip'));
assert.match(outputComponent, /readJobOutputFile\(job, name\)/, 'the output-authority resolver must remain unchanged');
assert.match(outputComponent, /<FileCard key=\{name\}/, 'Outputs should reuse the Project-file preview/download pattern');

const stickyCss = css.match(/\.hub-job-sticky \{[^}]+\}/)?.[0] ?? '';
assert.match(stickyCss, /position: sticky/);
assert.doesNotMatch(stickyCss, /background:\s*(?:#|white|rgb|var\(--bg\))/i, 'the sticky header must not become an opaque block');
assert.doesNotMatch(stickyCss, /backdrop-filter/, 'the shared glass recipe owns this surface');

console.log('v6.6.6.2 Hub presentation cleanup: PASS');
