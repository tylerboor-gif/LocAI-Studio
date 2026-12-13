// v6.8.8.8 session 9 (Y7, Y8), stage night-1: the night's read score and the teacher, per sleep pass, as counts and codes
// (scripts/tai-store/nightReport.mjs nightLearnMetrics; a dry read, no model call, changes nothing): how many of his
// sentences the read-score step scored, how many it found labelled and left out as a test run's, and its code; the paid
// turns the teacher found, the free answers it made, the differences by kind, its candidates, what it kept, the code for
// why none was, and whether a lesson's rows were waiting.
import { runPart } from './g0-lib.mjs';
// v6.8.8.8 s10 (A6): also whether the running launcher gave sleep its command reader (`readerWired`), and per pass whether
// the launcher that planned it was started from this checkout's commit (`p<n>LauncherThisBuild`; the commit is compared on
// the Mac, never posted).
export const run = (ctx) => runPart('night-learn', ctx, { sha: ctx.identity?.commit ?? '' });
