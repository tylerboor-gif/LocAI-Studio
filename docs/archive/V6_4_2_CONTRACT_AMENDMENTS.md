# v6.4.2 contract amendments

1. **One eligibility authority.** Every roster/picker asks `resolveRoster`; capability statements
   shown to users ask `capabilityState`. A missing profile cannot become a positive capability claim.
2. **Provider dispatch is exhaustive.** Roundtable/Hub speakers resolve to an explicit provider
   transport and credential. Unknown speakers throw; they never fall through to another provider.
3. **Connection is configuration-aware.** Alibaba requires key, real region and workspace. A key
   alone is not an executable connection.
4. **Evidence classes stay separate.** Provider claims, external benchmark records, LocAI-observed
   executions/outcomes and user preferences are displayed and stored independently.
5. **Recommendations do not execute.** They deterministically rank eligible models and preserve
   recommendation ID plus user-override state when a Role is created or changed.
6. **Calls are not outcomes.** A settled request records a `ModelExecution`; only task owners may
   record `ExecutionOutcome`. Missing outcomes yield Unknown rates, not implicit success.
7. **Unknown spend is not free.** Known metering without an authoritative rate remains Unknown and
   retains its usage evidence.
8. **Provider assets become local assets.** Expiring provider URLs are fetched through explicit
   allowlisted routes and archived; the remote URL never becomes durable Gallery truth.
