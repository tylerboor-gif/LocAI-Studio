# v6.8.2.3 financial authority audit — Gate G

Decision only. No three-way selector, migration, broker replacement or permission expansion was implemented. Source authority: `fullSendAuthority.ts`, `spendPosture.ts`, `durableBudget.ts`, canonical spending admission and existing Full Send/authority tests.

| Stored intent | Known job total | General Unknown price | Execution Unknown cost | Role wallets / execution allowances |
| --- | --- | --- | --- | --- |
| Legacy approved job, no posture or Full Send | Hard | Explicit existing approval only | Separate explicit existing approval only | Hard |
| Explicit Hard Stop | Hard, including with uncapped Full Send | Existing approval or active bound Full Send | Existing approval or active bound Full Send | Hard |
| Explicit Advisory | Alert target; authorized work may continue | Never implied by Advisory | Never implied by Advisory | Hard |
| Active bound capped Full Send + legacy intent | Hard | Authorized, unresolved charges retained | Authorized, unresolved charges retained | Hard |
| Active bound capped Full Send + Advisory | Alert target | Authorized | Authorized | Hard |
| Active bound uncapped Full Send + legacy/Advisory, separately confirmed | Alert target | Authorized | Authorized | Hard |
| Disarmed, stale, unbound or ended Full Send | Existing posture governs | Existing explicit approval only | Existing explicit approval only | Hard |

Full Send must be confirmed and bound to the approved fingerprint; plan staleness prevents activation. Explicit Hard Stop wins over the uncapped option. Stop disarms future Full Send work; finished jobs retain history but authority ends. Stored `allowUnknownSpend` and execution `allowUnknownCost` remain separate legacy approvals. None of these modes authorizes files, credentials, network, new tools, changed scope or unbounded recovery. Provider invoices are not capped by a local target. Unresolved charges remain exposure, never zero.

The proposed ascending three-way label cannot losslessly represent the current two axes: known-dollar stopping policy and Unknown-charge authorization. Full Send can coexist with Hard Stop; Advisory does not grant Unknown consent. Older descriptions of Standard/Full Send assume a hard default and need qualification when discussing new Advisory drafts; this is a documentation contradiction, not permission to change stored intent.

| Owner choice for a future release | Consequence | Recommendation |
| --- | --- | --- |
| Keep posture and Full Send as separate controls | Expresses existing authority and all legacy combinations | Recommended; improve explanatory copy |
| Three financial labels with explicit Full Send subchoices | Must retain Hard/Advisory known ceiling, Unknown dimensions, separate uncapped confirmation, exact plan binding and read-only legacy presentation | Possible only after owner approves exact contract and migration rules |
| Treat Full Send as universally unlimited | Loses Hard Stop precedence, role limits and Unknown distinctions | Reject |

No selection is implemented in v6.8.2.3. Future selector work requires separate owner sign-off after this audit.
