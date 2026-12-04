# Fix draft: skill-contract-manifests-36-comfy-director

## Change

Resolved blocking finding STD-01. The producer prepares append buffers once, validates complete prospective mapping and both log byte sequences with readState, then writes those same buffers. Separating newlines are included before validation. Invalid serialized mappings refuse before destination opens or directory creation. No JSON mapping family, conversion, blacklist, or historical rewrite was added.

The six existing tests remain. Two new behavior regressions cover submit/resubmit refusal on empty and historical projects, complete tree and input preservation, opaque tokens, repeated names, physical line order, all six event kinds, sticky stale decisions, and both readers after every successful event. Updated owner guidance and creator version 0.1.16. Contracts and native formats remain unchanged.

## Source

Commit: 27fbdcdad2d101404a369e7e1f2534c2e3016297

Tree: 62088fe37a31de9b212d07c43aee5a4585a22415

## Verification

Final scoped suite: 8 pass, 0 fail, 924 assertions. Existing lifecycle smoke and new prospective-byte smoke pass. Public manifest validate and individual resolve commands for all three contracts pass. Raw command evidence is retained under artifacts/evidence/fix-0014. The first validation attempt caught a removed loop-offset declaration; it was restored before the final passing run. Both attempts are retained. The supplied exact-source before-proof was read, not rerun unchanged.

All scenarios use disposable local fixtures. No media, provider, generation, purchase, network/Comfy service, or production mutation ran. Native status remains unobserved. No LSP, typecheck, formatter, or build was launched. Crash atomicity remains unchanged.

## Handoff

This fix does not establish acceptance or integration. Parent owns fresh full independent review, workflow projections, tracker publication, integration and pane/resource shutdown. Live run/broker identities are retained in owned-resources.json for natural-exit observation. No raw signals were sent.


Parent prospective producer/read validation passed at source `27fbdcdad2d101404a369e7e1f2534c2e3016297`; receipt `fix-complete-0015`. All prior verdicts are invalid for this changed source. Fresh full independent review required before integration.


Current exact-source full review SUCCESS at `27fbdcdad2d101404a369e7e1f2534c2e3016297`; completion `review-complete-0018`, immutable review `artifacts/reviews/review-review-0017.md`. Both axes and all four exact checks passed. Prior failures retained; finish remains required.


FINISHED. Published integration `ee913dbd34eb13366dc194cd5c4b75d540838f1e`; canonical ticket completed. Terminal proof `events/finish-complete-0026.yaml`; named cleanup, installed-base actual owner smoke, and unrelated working/index preservation verified.
