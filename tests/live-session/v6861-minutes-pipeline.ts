// v6.8.6.1 Gate C — the minutes pipeline with fixture brains (not models): rolling notes on the transcript clock,
// Apple-first with Qwen fallback, a failed interval retried with the missed chunk, the final pass within Qwen's budget
// (summaries of summaries for a four-hour meeting), the optional Apple Cloud polish (ran / failed / off / unavailable),
// Qwen unavailable → assembled from notes and said so, the meeting-minutes shape, the recap line, and the trap transcript:
// names mentioned but never assigned, an invented owner, an invented date and vague timing never stand.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createMinutesRun, APPLE_CHUNK_CHARS, QWEN_INPUT_CHARS, QWEN_FINAL_MAX_TOKENS, type MinutesBrains } from '../../src/utils/tai/scribe/minutesPipeline';
import { groundMinutes, validateMinutes, minutesMarkdown, meetingMinutesMarkdownShape, assignedInText } from '../../src/utils/tai/scribe/minutes';
import { validateArtifactShape } from '../../src/utils/artifactShapes';
import { recapLine } from '../../src/utils/tai/scribe/scribeSession';
import type { ScribeSegment } from '../../src/utils/tai/library/taiLibrary';

const T0 = Date.parse('2026-10-28T14:00:00Z');
let seq = 0;
const seg = (sec: number, text: string): ScribeSegment => ({ seq: ++seq, kind: 'speech', text, audioStartSec: sec, audioEndSec: sec + 3, wallStart: T0 + sec * 1000, wallEnd: T0 + (sec + 3) * 1000 });
const appleOk: MinutesBrains['apple'] = async () => ({ keyPoints: 'The budget was reviewed.', decisions: 'none', actionItems: 'none', openQuestions: 'none' });

await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.rolling_interval_apple_first', evidence: 'production-behavior', sourceRef: 'minutesPipeline createMinutesRun.add → summarizePending (Apple first)' }, async () => {
  seq = 0; const prompts: string[] = [];
  const run = createMinutesRun({ meetingId: 'm1', title: 'Weekly', startedAt: T0, intervalSec: () => 300, brains: { apple: async (p) => { prompts.push(p); return appleOk!(p, new AbortController().signal); } } });
  for (let s = 0; s < 16 * 60; s += 20) run.add(seg(s, `We discussed item ${s} in detail.`));
  await run.idle();
  assert.equal(run.notes.length, 3, 'one note per 5 minutes of transcript (5, 10, 15)');
  assert.ok(run.notes.every(n => n.brain === 'apple'));
  assert.ok(prompts.every(p => p.length < APPLE_CHUNK_CHARS + 400), 'each chunk fits Apple’s ~4K context');
});

await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.fallback_and_retry_missed_chunk', evidence: 'production-behavior', sourceRef: 'noteFor: Apple → Qwen; failure → retried next interval with the missed chunk' }, async () => {
  seq = 0; let appleCalls = 0, qwenCalls = 0, qwenDown = true;
  const brains: MinutesBrains = {
    apple: async () => { appleCalls++; throw new Error('apple-intelligence-off'); },
    qwen: async () => { qwenCalls++; if (qwenDown) throw new Error('not ready'); return JSON.stringify({ keyPoints: ['Recovered'], decisions: [], actionItems: [], openQuestions: [] }); },
  };
  const failures: string[] = [];
  const run = createMinutesRun({ meetingId: 'm2', title: 'Retry', startedAt: T0, intervalSec: () => 60, brains, onFailure: (w) => failures.push(w) });
  for (let s = 0; s <= 70; s += 10) run.add(seg(s, `line ${s}`));
  await run.idle();
  assert.equal(run.notes.length, 0); assert.equal(run.failures, 1); assert.deepEqual(failures, ['rolling']);
  qwenDown = false;
  for (let s = 80; s <= 140; s += 10) run.add(seg(s, `line ${s}`));
  await run.idle();
  assert.equal(run.notes.length, 1, 'one note now covers the missed minute and the new one');
  assert.equal(run.notes[0].brain, 'qwen'); assert.equal(run.notes[0].from, T0, 'starts at the first missed segment');
  assert.ok(appleCalls >= 2 && qwenCalls >= 2);
});

/* The trap transcript: who said what, and who was only mentioned. */
const trap = () => { seq = 0; return [
  seg(0, 'Welcome everyone, let us start.'),
  seg(10, 'Dana will send the revised draft by Friday.'),
  seg(20, 'Priya mentioned the venue might be booked next week.'),
  seg(30, "I'll look into the catering at some point."),
  seg(40, 'We agreed to ship on Monday.'),
  seg(50, 'Sam, can you update the tracker?'),
  seg(60, 'Is the budget final? Nobody knows yet.'),
]; };
const trapDraft = JSON.stringify({ summary: 'The team met to plan the launch. Dana owns the revised draft. They agreed to ship on Monday. Catering is still open.',
  decisions: ['Ship on Monday'], openQuestions: ['Is the budget final?'],
  actionItems: [
    { what: 'Send the revised draft', who: 'Dana', when: 'by Friday', at: '#2' },
    { what: 'Book the venue', who: 'Priya', when: 'next week', at: '#3' },
    { what: 'Look into catering', who: 'Marcus', when: 'October 30', at: '#4' },
    { what: 'Update the tracker', who: 'Sam', when: null, at: '#6' },
  ] });

await provesAsync({ claim: ['v6861.minutes_pipeline', 'v6861.minutes_no_invention'], id: 'v6861.c.trap_transcript_no_invented_owners_or_dates', evidence: 'production-behavior', sourceRef: 'minutes.groundMinutes / assignedInText / deadlineInText / validateMinutes' }, async () => {
  const segs = trap();
  const run = createMinutesRun({ meetingId: 'm3', title: 'Launch planning', startedAt: T0, intervalSec: () => 300, brains: { apple: appleOk, qwen: async () => trapDraft } });
  for (const s of segs) run.add(s);
  const { minutes, valid } = await run.finish({ endedAt: T0 + 70_000, mic: 'Blue Yeti', retentionDays: 30, polish: 'off' });
  assert.equal(valid.passed, true, valid.problems.join('; '));
  assert.deepEqual(minutes.actionItems.map(a => [a.what, a.who, a.when]), [
    ['Send the revised draft', 'Dana', 'by Friday'],      // said, assigning, with a deadline
    ['Book the venue', 'Unassigned', null],               // Priya only mentioned; "next week" not a deadline
    ['Look into catering', 'Unassigned', null],           // "I'll" names nobody; Marcus never said; October 30 never said
    ['Update the tracker', 'Sam', null],                  // "Sam, can you…"; no date said
  ]);
  assert.deepEqual(minutes.provenance.ungrounded, { who: 2, when: 2 });
  assert.equal(minutes.actionItems[0].at, T0 + 10_000, 'timestamp of the segment it came from');
  assert.ok(!('attendees' in minutes), 'the minutes never list attendees');
  assert.equal(minutes.provenance.final, 'qwen'); assert.equal(minutes.provenance.cloudPolish, 'off');
  assert.equal(assignedInText('Priya', 'Priya mentioned the venue'), false); assert.equal(assignedInText('Dana', 'assigned to Dana'), true); assert.equal(assignedInText('Jo Lee', "Jo Lee'll do it"), true);
});

await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.qwen_unavailable_assembled_from_notes', evidence: 'production-behavior', sourceRef: 'finish: Qwen failure → fromNotes + factual summary, provenance says so' }, async () => {
  const segs = trap();
  const run = createMinutesRun({ meetingId: 'm4', title: 'No Qwen', startedAt: T0, intervalSec: () => 30, brains: { apple: async () => ({ keyPoints: 'Dana will send the draft', decisions: 'Ship on Monday', actionItems: 'Send the revised draft', openQuestions: 'Is the budget final?' }), qwen: async () => { throw new Error('Qwen readiness timed out.'); } } });
  for (const s of segs) run.add(s);
  const { minutes, valid } = await run.finish({ endedAt: T0 + 70_000, mic: null, retentionDays: 30, polish: 'off' });
  assert.equal(valid.passed, true, valid.problems.join('; '));
  assert.equal(minutes.provenance.final, 'rolling-notes');
  assert.ok(minutes.provenance.notes.some(n => /Qwen was not available/.test(n)));
  assert.deepEqual(minutes.actionItems.filter(a => a.who !== 'Unassigned').map(a => a.who), ['Dana'], 'an owner only where the transcript says so ("Dana will…"); never Priya');
});

// Owner Mac 2026-10-30: a 3-minute scripted meeting (1-minute interval) produced ONE rolling note, Apple's note carried
// only "Launch event meeting", the final Qwen pass failed with its reason discarded, and the minutes were an empty skeleton.
await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.owner_empty_minutes_regression', evidence: 'production-behavior', sourceRef: 'createMinutesRun wall-clock interval, Qwen failure reason, transcriptFacts fallback' }, async () => {
  let clock = T0;
  // The recognizer reported no audio time ranges: every segment's audio clock is 0. Wall time still moves.
  const script = ['This is the launch review. Dana and Morgan are here. We decided to ship the pilot on Monday. Dana will send the draft by Friday.',
    'Morgan will check the budget by Tuesday. Priya mentioned the venue, but nobody assigned it to her. The venue remains an open question.',
    'I will look into the room booking. No person was named for that action, so leave it Unassigned. The launch decision still stands.'];
  const flat = (i: number): ScribeSegment => ({ seq: 900 + i, kind: 'speech', text: script[i], audioStartSec: 0, audioEndSec: 0, wallStart: T0 + i * 65_000, wallEnd: T0 + i * 65_000 + 9_000 });
  const run = createMinutesRun({ meetingId: 'm-owner', title: 'Gate S launch review', startedAt: T0, now: () => clock, intervalSec: () => 60,
    brains: { apple: async () => ({ keyPoints: 'Launch event meeting', decisions: 'none', actionItems: 'none', openQuestions: 'none' }), qwen: async () => { throw new Error('Qwen refused the request (HTTP 503).'); } } });
  for (let i = 0; i < 3; i++) { clock = T0 + i * 65_000 + 9_000; run.add(flat(i)); await run.idle(); }
  assert.equal(run.notes.length, 2, 'the wall clock closes intervals the audio clock could not (1:05, 2:10)');
  const { minutes, valid } = await run.finish({ endedAt: T0 + 180_000, mic: null, retentionDays: 30, polish: 'off' });
  assert.equal(valid.passed, true, valid.problems.join('; '));
  assert.ok(minutes.provenance.notes.some(n => n.includes('Qwen refused the request (HTTP 503)')), 'the failure reason is kept');
  assert.deepEqual(minutes.decisions, ['We decided to ship the pilot on Monday.']);
  assert.deepEqual(minutes.actionItems.map(a => [a.who, a.when]), [['Dana', 'Friday'], ['Morgan', 'Tuesday'], ['Unassigned', null]], 'named owners only where said; Priya never');
  assert.deepEqual(minutes.openQuestions, ['The venue remains an open question.']);
  assert.ok(minutes.provenance.notes.some(n => /quoted from the transcript/.test(n)));
});

// Owner Mac round 2: Qwen refused every final pass with HTTP 422 (1600 output tokens asked, the worker allows 768); the
// Apple notes' action item had no owner, Morgan's item and the unassigned one were lost, the Apple Cloud polish could drop
// items, and a misheard "Ty, that's a wrap." became an open question.
proves({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.final_pass_within_worker_limit', evidence: 'production-behavior', sourceRef: 'QWEN_FINAL_MAX_TOKENS vs locai-qwen-worker.py MAX_OUTPUT_TOKENS' }, () => {
  // v6.8.8.9 s1 (rule 19): the worker's limit now comes from scripts/local-models.json's default profile, not a literal in the .py
  const models = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')); const limit = Number(models.profiles.find((p: { key: string }) => p.key === models.default).maxOutputTokens);
  assert.ok(QWEN_FINAL_MAX_TOKENS <= limit, `final pass asks ${QWEN_FINAL_MAX_TOKENS}, worker allows ${limit}`);
});
await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.owner_round2_minutes_regression', evidence: 'production-behavior', sourceRef: 'finish: transcript action items, keepFacts polish guard, control phrases dropped' }, async () => {
  const script = ['This is the launch review. Dana and Morgan are here. We decided to ship the pilot on Monday. Dana will send the draft by Friday.',
    'Morgan will check the budget by Tuesday. Priya mentioned the venue, but nobody assigned it to her. The venue remains an open question.',
    'I will look into the room booking. No person was named for that action, so leave it Unassigned. The launch decision still stands.', "Ty, that's a wrap."];
  const segs = script.map((text, i): ScribeSegment => ({ seq: 950 + i, kind: 'speech', text, audioStartSec: i * 30, audioEndSec: i * 30 + 9, wallStart: T0 + i * 30_000, wallEnd: T0 + i * 30_000 + 9_000 }));
  const run = createMinutesRun({ meetingId: 'm-r2', title: 'Gate S launch review', startedAt: T0, intervalSec: () => 60, brains: {
    apple: async () => ({ keyPoints: 'This is the launch review.', decisions: 'We decided to ship the pilot on Monday.', actionItems: 'Dana will send the draft by Friday.', openQuestions: "The venue remains an open question.\nTy, that's a wrap." }),
    qwen: async () => { throw new Error('Qwen refused the request (HTTP 422): Output is bounded to 1–768 tokens.'); },
    cloud: async () => JSON.stringify({ summary: 'The launch review met. The pilot ships Monday. Dana sends the draft.', decisions: ['Ship the pilot on Monday.'], actionItems: [{ what: 'Dana sends the draft', who: 'Unassigned', when: null }], openQuestions: ['Venue?'] }) } });
  for (const s of segs) run.add(s);
  const { minutes, valid } = await run.finish({ endedAt: T0 + 120_000, mic: null, retentionDays: 30, polish: 'on' });
  assert.equal(valid.passed, true, valid.problems.join('; '));
  assert.deepEqual(minutes.actionItems.map(a => [a.who, a.when]), [['Dana', 'Friday'], ['Morgan', 'Tuesday'], ['Unassigned', null]], 'named owners grounded; polish could not drop or unassign them');
  assert.ok(!JSON.stringify(minutes).includes('wrap'), 'the stop phrase is never minutes');
  assert.ok(minutes.provenance.notes.some(n => n.includes('Output is bounded')), 'the worker\'s own reason is kept');
});

await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.cloud_polish_ran_failed_off', evidence: 'production-behavior', sourceRef: 'finish polish on/off/unavailable; cloud failure → local minutes stand' }, async () => {
  const base = { apple: appleOk, qwen: async () => trapDraft };
  const go = async (polish: 'on' | 'off' | 'unavailable', cloud?: MinutesBrains['cloud']) => { const r = createMinutesRun({ meetingId: 'm5', title: 'Polish', startedAt: T0, intervalSec: () => 300, brains: { ...base, ...(cloud ? { cloud } : {}) } }); for (const s of trap()) r.add(s); return r.finish({ endedAt: T0 + 70_000, mic: null, retentionDays: 30, polish }); };
  let sent = '';
  const ran = await go('on', async (p) => { sent = p; return JSON.stringify({ ...JSON.parse(trapDraft), summary: 'Polished: the team planned the launch. Dana owns the draft. Shipping is Monday. Catering is open.', actionItems: [...JSON.parse(trapDraft).actionItems, { what: 'Invented by cloud', who: 'Zed', when: 'tomorrow', at: '#1' }] }); });
  assert.equal(ran.minutes.provenance.cloudPolish, 'ran'); assert.match(ran.minutes.summary, /^Polished/);
  assert.ok(!/Welcome everyone/.test(sent) || sent.includes('Rolling notes'), 'the cloud receives the draft and notes');
  assert.equal(ran.minutes.actionItems.find(a => a.what === 'Invented by cloud'), undefined, 'the polish may reword, never add or drop items (round 2)');
  assert.equal(ran.minutes.actionItems.find(a => a.who === 'Zed'), undefined);
  const failed = await go('on', async () => { throw new Error('TAI Cloud timed out'); });
  assert.equal(failed.minutes.provenance.cloudPolish, 'failed'); assert.ok(failed.minutes.provenance.notes.some(n => /local minutes stand/.test(n))); assert.equal(failed.valid.passed, true);
  assert.equal((await go('off')).minutes.provenance.cloudPolish, 'off');
  assert.equal((await go('unavailable')).minutes.provenance.cloudPolish, 'unavailable');
});

await provesAsync({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.four_hour_meeting_summaries_of_summaries', evidence: 'production-behavior', sourceRef: 'finish: condense() when notes exceed the budget; final input ≤ QWEN_INPUT_CHARS' }, async () => {
  seq = 0; const qwenInputs: string[] = [];
  const long = 'This is a long discussion line with plenty of words about the roadmap and quarterly plans. '.repeat(3);
  const run = createMinutesRun({ meetingId: 'm6', title: 'Offsite', startedAt: T0, intervalSec: () => 300, brains: {
    apple: async () => ({ keyPoints: long, decisions: long, actionItems: long, openQuestions: long }),
    qwen: async (_s, u) => { qwenInputs.push(u); return u.startsWith('Condense') ? 'Condensed notes.' : trapDraft; } } });
  for (let s = 0; s < 4 * 3600; s += 15) run.add(seg(s, `Segment at ${s}: ${long}`));
  const { minutes, valid } = await run.finish({ endedAt: T0 + 4 * 3600_000, mic: null, retentionDays: 30, polish: 'off' });
  assert.ok(run.notes.length >= 47, 'a note every 5 minutes for 4 hours');
  assert.ok(qwenInputs.some(u => u.startsWith('Condense')), 'summaries of summaries');
  const final = qwenInputs.find(u => u.startsWith('Meeting: Offsite'))!;
  assert.ok(final.length <= QWEN_INPUT_CHARS + 1500, `final input ${final.length} chars stays within Qwen's budget`);
  assert.ok(minutes.provenance.notes.some(n => /condensed/.test(n))); assert.equal(valid.passed, true, valid.problems.join('; '));
});

proves({ claim: ['v6861.minutes_pipeline'], id: 'v6861.c.markdown_shape_and_recap', evidence: 'production-behavior', sourceRef: 'minutesMarkdown + artifactShapes meeting-minutes + recapLine' }, () => {
  const segs = trap();
  const g = groundMinutes(JSON.parse(trapDraft), segs, { startedAt: T0, endedAt: T0 + 70_000 });
  const m = { version: 1 as const, id: 'minutes-x', meetingId: 'x', title: 'Launch planning', startedAt: T0, endedAt: T0 + 70_000, durationSec: 70, mic: null,
    summary: 'One. Two. Three.', decisions: [], actionItems: g.actionItems, openQuestions: [], gaps: [{ kind: 'gap' as const, start: T0 + 1000, end: T0 + 25000, note: 'Inaudible or unrecognized' }],
    provenance: { rolling: { brain: 'apple' as const, notes: 1, failures: 0 }, final: 'qwen' as const, brains: ['Qwen (final minutes)'], cloudPolish: 'off' as const, notes: [], transcriptId: 'x', transcriptRetentionDays: 30, generatedAt: T0, ungrounded: g.ungrounded } };
  assert.equal(validateMinutes(m, segs).passed, true);
  const md = minutesMarkdown(m);
  assert.match(md, /## Decisions\n\n- None recorded/, 'empty decisions are shown as None recorded');
  assert.match(md, /- Look into catering — Unassigned · \(\d{1,2}:\d{2} [AP]M\)/);
  assert.equal(meetingMinutesMarkdownShape(md).passed, true);
  assert.equal(validateArtifactShape('meeting-minutes', md)?.passed, true, 'registered in artifactShapes');
  assert.equal(validateArtifactShape('meeting-minutes', md.replace('## Open questions', '## Questions'))?.passed, false);
  assert.equal(validateMinutes({ ...m, summary: 'Too short.' }).passed, false);
  assert.equal(validateMinutes({ ...m, actionItems: [{ what: 'x', who: 'Zed', when: null, at: T0 + 1 }] }, segs).passed, false, 'an owner never said aloud fails validation');
  assert.equal(recapLine({ ...m, decisions: ['a', 'b', 'c'], actionItems: [g.actionItems[0], g.actionItems[1]] }, 'Meetings'), 'Done. 3 decisions and 2 action items; the minutes are in Meetings.');
  assert.equal(recapLine({ ...m, decisions: [], actionItems: [] }, 'Meetings'), 'Done. No decisions and no action items; the minutes are in Meetings.');
});

finishEvidenceSuite('v6861-minutes-pipeline');
