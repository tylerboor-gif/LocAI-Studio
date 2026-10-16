# Gate B — launcher GitHub read boundary

Implemented fixed private repository REST transport, bounded paginated/conditional reads and shape projection; exact derived issue URLs, PR filtering, real labels/milestones, open/closed state/reason and comments. Error bodies never relay provider text/credentials. Rate-limit backoff, malformed/oversized JSON, network abort and stale-response cache sequencing are fixture covered. Transport is Node-only; React client contains no token or arbitrary GitHub URL/verb surface.

New routes enforce loopback Host, exact known UI origins (localhost/127.0.0.1:5173 or :8081), X-LocAI-Client and expiring capability plus Origin on POST. Unapproved hosted sandbox origins fail closed. Existing launcher legacy endpoints are unchanged; this boundary is stronger. Product write service is not connected until Gate C owner preview. Existing offline guard unchanged.

Mac helper uses native NSSecureTextField and SecItemAdd/Update; reads use private fd3, never stdout, browser, argv or environment. Linux credential injection is fixture-only. Native Keychain compile/live behavior remains OWNER MAC PENDING, not cloud PASS. No token provisioned or setting changed. Browser connection UI comes in C.

Version/package lock root/APP_VERSION now 6.8.4.3. No third-party dependency changes. Existing releases/manifests retained; v6.8.4.3 manifest retains all 17 suites and adds new service regression in provider-wire. Current release note explicitly candidate/pending.

Focused verification: github-service and permanent-suites, 2 executed / 2 PASS / 0 failed/skipped/reused/unknown, uncached; original exit 0. Narrow browser client ESLint clean. An intermediate timeout fixture exposed an unref timer causing unsettled await; bounded request timer remains referenced for its lifetime, then clears; original failed receipt retained externally. Raw evidence: /workspace/artifacts/LocAI-v6.8.4.3-engineering/gate-b-verified-report. No full grid. C must add mutation conflict/idempotency and UI ordering fixtures. D must add publisher fixture/live approval boundary.
