// ── tests/v6661-buildcrew.ts (v6.6.6.1 §13) — THE PARENT DOES NOT EDIT THE CHILDREN ──
//
// The observed defect: Build Crew master said Off while children displayed On,
// and turning the parent On forced every child option On. There was no state
// model to be wrong — the master was bound straight to `settings.failover`,
// "Durable checkpoints" and "Resume same workspace" were hard-coded `On` pills
// that no setting backed, and "Auto failover" re-rendered the master. Two of
// the three children were decoration and the third WAS the parent.
//
// §13.4 specifies the regression this must pass, and it is the sixth step that
// matters: after off and on again, the child configuration is EXACTLY what it
// was. Not defaults, not all-on — exactly.
//
// $0. No provider, no network, no browser.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import {
  buildCrewOf, buildCrewActive, setBuildCrewPreference, effectiveFailover, normalizeBuildCrew,
  ensureJobsLoaded, getJobs,
  BUILD_CREW_DEFAULTS, type BuildCrewSettings, type JobSettings,
} from '../src/utils/hub';
import { idbPut } from '../src/utils/idb';

/* The window globals the persist path expects. */
(globalThis as { window?: unknown }).window ??= globalThis;

type CrewSettings = Pick<JobSettings, 'buildCrew' | 'failover'>;

// ── §13.4 — the required regression, step by step ──────────────────────────

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.134.off_then_on_restores_the_exact_child_configuration',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts buildCrewOf + setBuildCrewPreference',
}, () => {
  let settings: CrewSettings = { buildCrew: { ...BUILD_CREW_DEFAULTS } };
  const set = (key: keyof BuildCrewSettings, value: boolean) => {
    settings = { ...settings, buildCrew: setBuildCrewPreference(settings, key, value) };
  };

  // 1 — durable on
  set('durableCheckpoints', true);
  assert.equal(buildCrewOf(settings).durableCheckpoints, true);

  // 2 — resume on
  set('resumeSameWorkspace', true);
  assert.equal(buildCrewOf(settings).resumeSameWorkspace, true);

  // 3 — failover off
  set('autoFailover', false);
  assert.equal(buildCrewOf(settings).autoFailover, false);

  const configured = { ...buildCrewOf(settings) };
  assert.deepEqual(configured, {
    enabled: true, durableCheckpoints: true, resumeSameWorkspace: true, autoFailover: false,
  });

  // 4 — parent off
  set('enabled', false);
  const whileOff = buildCrewOf(settings);
  assert.equal(whileOff.enabled, false);
  /* ⚠️ THE CORE PROPERTY. Turning the parent off must not touch a child value.
     The configuration is retained; only the behaviour stops. */
  assert.equal(whileOff.durableCheckpoints, true, 'the parent rewrote a child on the way off');
  assert.equal(whileOff.resumeSameWorkspace, true, 'the parent rewrote a child on the way off');
  assert.equal(whileOff.autoFailover, false, 'the parent rewrote a child on the way off');
  /* And nothing recovery-related is ACTIVE while it is off. */
  assert.equal(buildCrewActive(settings, 'durableCheckpoints'), false);
  assert.equal(buildCrewActive(settings, 'resumeSameWorkspace'), false);
  assert.equal(buildCrewActive(settings, 'autoFailover'), false);

  // 5 — parent on
  set('enabled', true);

  // 6 — exact child state restored
  assert.deepEqual(buildCrewOf(settings), configured,
    're-enabling must restore the exact prior child configuration, not the defaults and not all-on');
  assert.equal(buildCrewActive(settings, 'durableCheckpoints'), true);
  assert.equal(buildCrewActive(settings, 'autoFailover'), false,
    'a child that was off must still be off after the parent comes back');
});

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.132.turning_the_parent_on_does_not_force_children_on',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts setBuildCrewPreference',
}, () => {
  /* The reported symptom, directly: parent On forcing all child options On. */
  const allOff: CrewSettings = {
    buildCrew: { enabled: false, durableCheckpoints: false, resumeSameWorkspace: false, autoFailover: false },
  };
  const enabled = setBuildCrewPreference(allOff, 'enabled', true);
  assert.deepEqual(enabled, {
    enabled: true, durableCheckpoints: false, resumeSameWorkspace: false, autoFailover: false,
  }, 'the master forced children on');

  /* And a child change never moves the master. */
  const childChanged = setBuildCrewPreference({ buildCrew: enabled }, 'autoFailover', true);
  assert.equal(childChanged.enabled, true);
  const childChangedWhileOff = setBuildCrewPreference(allOff, 'autoFailover', true);
  assert.equal(childChangedWhileOff.enabled, false,
    'editing a child while the master is off must not switch the master on');
  assert.equal(childChangedWhileOff.autoFailover, true,
    'a child must be editable while the master is off — the configuration is retained, not frozen');
});

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.legacy_jobs_open_with_the_behaviour_they_already_had',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts buildCrewOf legacy migration',
}, () => {
  /* A job saved before v6.6.6.1 carries only `failover`. Deriving the child
     from it once, here, is what stops a migration from silently turning
     automatic failover on for jobs that never had it. */
  const legacyAsk: CrewSettings = { failover: 'ask' };
  assert.equal(buildCrewOf(legacyAsk).autoFailover, false);
  assert.equal(buildCrewOf(legacyAsk).enabled, true);
  assert.equal(buildCrewOf(legacyAsk).durableCheckpoints, true);

  const legacyAuto: CrewSettings = { failover: 'auto-same-or-cheaper' };
  assert.equal(buildCrewOf(legacyAuto).autoFailover, true);
  assert.equal(effectiveFailover(legacyAuto), 'auto-same-or-cheaper',
    'a legacy job with automatic failover must keep it');

  /* An explicit configuration always wins over the legacy field, so a migrated
     job cannot be dragged back by a stale `failover` value. */
  const both: CrewSettings = {
    failover: 'auto-same-or-cheaper',
    buildCrew: { enabled: true, durableCheckpoints: true, resumeSameWorkspace: true, autoFailover: false },
  };
  assert.equal(buildCrewOf(both).autoFailover, false);
  assert.equal(effectiveFailover(both), 'ask');
});

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.master_gates_behaviour_without_rewriting_the_preference',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts effectiveFailover + scheduler/resume callsites',
}, () => {
  /* §13.3 — "Parent controls whether recovery behavior is active. Parent does
     NOT rewrite child preference values." Two functions, two questions. */
  const configured: CrewSettings = {
    buildCrew: { enabled: false, durableCheckpoints: true, resumeSameWorkspace: true, autoFailover: true },
  };
  assert.equal(buildCrewOf(configured).autoFailover, true, 'the preference is on');
  assert.equal(buildCrewActive(configured, 'autoFailover'), false, 'the behaviour is not active');
  assert.equal(effectiveFailover(configured), 'ask', 'the scheduler must see ask while the master is off');

  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  /* The legacy `failover` field is still the wire the existing recovery
     machinery reads — §0.3 keeps that substrate — but it is DERIVED rather than
     being the master's storage. That is what lets the master stop the behaviour
     without touching the preference. */
  assert.match(hub, /policy: effectiveFailover\(job\.settings\)/,
    'the resume/failover authority must read the effective policy');
  assert.match(hub, /failover: effectiveFailover\(job\.settings\)/,
    'the ledger policy must read the effective policy');
  assert.match(hub, /buildCrewActive\(crewJob\.settings, 'autoFailover'\)/,
    'the scheduler must ask whether the behaviour is active, not what the child is set to');
  /* ⚠️ EXACTLY ONE PLACE MAY READ THE RAW FIELD: the legacy migration inside
     `buildCrewOf`, which translates a pre-v6.6.6.1 job once. Anywhere else it
     would be a callsite deciding behaviour from the preference again, which is
     the bug. So this counts rather than forbids, and checks where it lives. */
  const rawReads = hub.match(/settings\.failover === 'auto-same-or-cheaper'/g) ?? [];
  assert.equal(rawReads.length, 1, 'a callsite is reading the raw preference instead of the effective policy');
  const migration = hub.slice(hub.indexOf('export function buildCrewOf'), hub.indexOf('export function buildCrewActive'));
  assert.match(migration, /settings\.failover === 'auto-same-or-cheaper'/,
    'the single raw read must be the legacy migration and nothing else');

  const crewUi = readFileSync('src/components/HubBuildCrew.tsx', 'utf8');
  assert.match(crewUi, /buildCrewActive\(job\.settings, 'autoFailover'\)/);
  assert.doesNotMatch(crewUi, /\(job\.settings\.failover \?\? 'ask'\) === 'auto-same-or-cheaper'/);
});

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.card_mounts_three_real_children_not_hard_coded_pills',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx [data-build-crew]',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const start = ui.indexOf('data-build-crew>');
  assert.ok(start > 0, 'the Build Crew card must be mounted');
  const card = ui.slice(start, ui.indexOf('</section>', start));

  /* ⚠️ THE DEFECT, EXACTLY: two of the three rows used to be literal markup.
     `<span className="nj-pill on">On</span>` with no setting behind it cannot
     be turned off, cannot be retained, and cannot be restored. */
  assert.doesNotMatch(card, /className="nj-pill on">On</,
    'a child is a hard-coded On pill again rather than a real preference');
  assert.doesNotMatch(card, /This cannot be turned off/);

  /* Three children, each an input bound to its own persisted preference. */
  assert.match(card, /data-build-crew-master/);
  assert.match(card, /data-build-crew-child=\{key\}/);
  for (const key of ['durableCheckpoints', 'resumeSameWorkspace', 'autoFailover']) {
    assert.ok(card.includes(`'${key}'`), `child ${key} must be a real preference`);
  }
  /* Every write goes through the one function that cannot rewrite siblings. */
  const writes = card.match(/setBuildCrewPreference\(s, /g) ?? [];
  assert.equal(writes.length, 2, 'the master and the children must share one write path');
  assert.doesNotMatch(card, /buildCrew: \{ \.\.\./, 'a callsite is constructing crew state inline');

  /* §13.3 — off means visually inactive with the configuration retained, and
     the card says so rather than leaving the owner to guess. */
  assert.match(card, /crew-inactive/);
  assert.match(card, /On · inactive/, 'a configured-on child must say it is merely inactive');
  assert.match(card, /kept exactly as they are and come/);
  /* The master's own tooltip must not promise it edits the children. */
  assert.match(card, /It does not change what the options below are set to/);
});

// ── owner amendment — persistence / reload through the REAL load path ──────

await provesAsync({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.reload_preserves_configuration_and_normalizes_legacy_once',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts ensureJobsLoaded → normalizeBuildCrew',
}, async () => {
  const base = {
    id: '', name: '', projectId: '', goal: '', roles: [], tasks: [], status: 'draft',
    spendByRole: {}, totalUsd: 0, estimate: { plan: 0, job: 0 }, log: [], createdAt: 1, updatedAt: 1,
  };
  /* Three stored jobs, as three different histories would have written them. */
  await idbPut('hub:jobs', JSON.stringify([
    /* A v6.6.6.1 job: master OFF, children configured on/on/off. */
    { ...base, id: 'job_new', settings: {
      maxParallel: 1, reviewGate: false, jobCeilingUsd: 0, readAll: true, output: 'job', compactAtEnd: false,
      buildCrew: { enabled: false, durableCheckpoints: true, resumeSameWorkspace: true, autoFailover: false },
      failover: 'ask',
    } },
    /* A pre-v6.6.6.1 job that HAD automatic failover. */
    { ...base, id: 'job_legacy_auto', settings: {
      maxParallel: 1, reviewGate: false, jobCeilingUsd: 0, readAll: true, output: 'job', compactAtEnd: false,
      failover: 'auto-same-or-cheaper',
    } },
    /* A pre-v6.6.6.1 job with no failover field at all. */
    { ...base, id: 'job_legacy_none', settings: {
      maxParallel: 1, reviewGate: false, jobCeilingUsd: 0, readAll: true, output: 'job', compactAtEnd: false,
    } },
  ]));

  await ensureJobsLoaded();
  const byId = Object.fromEntries(getJobs().map(j => [j.id, j]));

  /* Reload preserved the exact configuration, master off included. */
  assert.deepEqual(byId.job_new.settings.buildCrew, {
    enabled: false, durableCheckpoints: true, resumeSameWorkspace: true, autoFailover: false,
  });
  assert.equal(effectiveFailover(byId.job_new.settings), 'ask');

  /* ⚠️ THE MIGRATION TRAP. `DEFAULT_SETTINGS` carries its own `buildCrew`
     (autoFailover: false). A naive merge would hand this legacy job the
     defaults and silently switch off the automatic failover it had. */
  assert.equal(byId.job_legacy_auto.settings.buildCrew?.autoFailover, true,
    'a legacy job with automatic failover lost it on load');
  assert.equal(byId.job_legacy_auto.settings.buildCrew?.enabled, true);
  assert.equal(byId.job_legacy_auto.settings.failover, 'auto-same-or-cheaper');

  assert.deepEqual(byId.job_legacy_none.settings.buildCrew, BUILD_CREW_DEFAULTS);
  assert.equal(byId.job_legacy_none.settings.failover, 'ask');

  /* After load, `buildCrew` is STORED on every job: the legacy field is now a
     projection of it, never an independent input. Flip the preference on the
     migrated job and the derived field must follow. */
  const flipped = normalizeBuildCrew({
    buildCrew: setBuildCrewPreference(byId.job_legacy_auto.settings, 'autoFailover', false),
    failover: 'auto-same-or-cheaper', // stale — must be overridden by the authority
  });
  assert.equal(flipped.buildCrew.autoFailover, false);
  assert.equal(flipped.failover, 'ask', 'the legacy field must be derived from the preference, not kept as its own truth');
});

proves({
  claim: 'hub.buildcrew_state',
  id: 'buildcrew.a11y_semantics_match_operability',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx [data-build-crew-children]',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const start = ui.indexOf('data-build-crew>');
  /* Comments stripped: the card's own comment explains WHY aria-disabled is
     absent, and a test that cannot tell an explanation from markup is not a test. */
  const card = ui.slice(start, ui.indexOf('</section>', start)).replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  /* The children remain editable while the master is off — deliberately, so
     the owner can inspect and configure recovery without enabling it. A
     control that permits interaction must not tell assistive technology it is
     disabled. Inactivity is a visible state, not a semantics claim. */
  assert.doesNotMatch(card, /aria-disabled/, 'editable children must not be announced as disabled');
  assert.doesNotMatch(card, /\bdisabled=\{!buildCrew\.enabled\}/, 'children must stay operable while the master is off');
  assert.match(card, /data-crew-active=\{buildCrew\.enabled \? 'true' : 'false'\}/,
    'active vs configured must be distinguishable from the DOM');
  assert.match(card, /On · inactive/);
  assert.match(card, /crew-inactive/);
  const css = readFileSync('src/styles/36-v6661.css', 'utf8');
  assert.match(css, /\.nj-res-rows\.crew-inactive \{ opacity/, 'inactive must be a visual state');
  assert.doesNotMatch(css, /crew-inactive[^}]*pointer-events:\s*none/, 'dimming must not remove operability');
});

finishEvidenceSuite('v6.6.6.1 Build Crew state model');
