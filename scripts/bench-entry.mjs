/* v6.6.6.1 — the CLI's view of the bench: execution plus the shared report
   authority. Kept as a file rather than an inline stdin entry so the bundle
   boundary is visible in the repo.

   `planCoverage` (the retired v6.6.6 hand-maintained claim list) is NOT
   re-exported. Historical runs keep their stored manifests; nothing new is
   graded against that list again. */
export * from '../src/utils/bench/lanes';
export * from '../src/utils/bench/report';
export * from '../src/utils/bench/planClaims';
export * from '../src/utils/bench/planGrading';
export * from '../src/utils/bench/receipts';
export * from '../src/utils/bench/assertions';
/* v6.6.6.8 TB-04 — the build contract (primary plan + ordered corrective addenda). */
export * from '../src/utils/bench/buildContract';
export * from '../src/utils/bench/buildManifest';

/* Release-process artifact checks use the same permanent release manifest. */
export {releaseManifest} from '../src/utils/bench/suites';
