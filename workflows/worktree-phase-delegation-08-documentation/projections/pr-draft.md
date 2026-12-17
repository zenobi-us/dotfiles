---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-08-documentation
receipt_id: start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e
source_commit: 1cfa1a9af621b3fb9958afddb0e7f5c43f9c9859
source_tree: 31ef5d97f0540d14908df277c41300d5d5833a2a
---

# Document and verify phase delegation configuration

## Problem

The static build rejected the capture guide without a title. The generated Tern overview and guide links repeated the site base and returned 404.

## Implementation

Add the required Capture an idea title and keep compiled module link targets site-root-relative. Prose adds the site base once. Both authored Tern links stay GitHub-relative in the source Markdown.

## Changed files

- `docs/website/src/lib/module-collections.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`

## Validation

- [Unmodified typecheck, static build, prerender, and canonical guide export passed.](../artifacts/evidence/phase-start-0011/website-build.log)
- [Both authored Tern links led to HTTP 200 pages at 1280 and 390 CSS pixels. Capture and phase guide titles were visible without overflow.](../artifacts/evidence/phase-start-0011/browser-checks.json)
- [Both TOML blocks, five phase selections, 35 source links, two static site routes, and module ownership passed.](../artifacts/evidence/phase-start-0011/examples-and-links.log)
- [Policy route resolved using the documented command.](../artifacts/evidence/phase-start-0011/documented-commands.log)
- [Read-only direct inspector matched the policy path and five phase rows.](../artifacts/evidence/phase-start-0011/documented-commands.log)
- [Router output matched the direct inspector byte-for-byte.](../artifacts/evidence/phase-start-0011/documented-commands.log)
- [38 policy owner tests passed.](../artifacts/evidence/phase-start-0011/policy-and-storage-tests.log)
- [15 selected policy-storage owner tests passed; 23 were filtered.](../artifacts/evidence/phase-start-0011/policy-and-storage-tests.log)
- [All six documentation tests passed, including cross-document heading fragments and source link provenance.](../artifacts/evidence/phase-start-0011/markdown-tests.log)
- [The documented Tern commands linked both plugins in isolation, and a second run preserved both links without starting a daemon.](../artifacts/evidence/phase-start-0011/tern-commands.log)

## Review, findings, and merge status

No independent review or integration was attempted in this phase. The prior build and navigation failures no longer reproduce on this commit.

## Verification limits

- The capture guide renders the title in both the page header and its original Markdown body. The approved change preserves the original body.
- The GitHub-relative Tern links have no fragment in this source; the Markdown compiler test covers fragment retention.
- Browser verification served the exact production static output on loopback. It did not test the hosted deployment or mutate the browser session outside the isolated preview.
- Policy commands were read-only. Policy tests used fixtures; they do not prove real provider access or invisible routing. No review, submit, finish, live Tern GUI, macOS or Windows setup was run.
- The preview server and browser sessions were closed. The dispatcher owns worker shutdown and transport acknowledgement.

## Supporting records

- [Canonical ticket](../../../tracker/tickets/worktree-phase-delegation-08-documentation.md)
- [Current authorization](../events/start-takeover-approved-0010.yaml)
- [Current phase start](../events/start-0011.yaml)
- [Implementation result](../events/start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.yaml)
- [Previous implementation result](../events/start-result-f22fa324-6084-44d1-acf6-e07207c979a8.yaml)
- [Previous attempt draft](../artifacts/snapshots/pr-draft-start-result-f22fa324-6084-44d1-acf6-e07207c979a8.md)
- [Unchanged GitHub-relative Markdown destinations](../artifacts/evidence/phase-start-0011/github-relative-links-verified.log)
- [Original verification and early attempts](implementation-log.md)
- [Browser and preview cleanup](../artifacts/evidence/phase-start-0011/visual-browser-closed.log) · [preview listener closed](../artifacts/evidence/phase-start-0011/preview-closed.log)
- [Capture guide, desktop](../artifacts/evidence/phase-start-0011/capture-an-idea-1280.png) · [narrow](../artifacts/evidence/phase-start-0011/capture-an-idea-390.png)
- [Tern guide, desktop](../artifacts/evidence/phase-start-0011/tern-guide-1280.png) · [narrow](../artifacts/evidence/phase-start-0011/tern-guide-390.png)
- [Phase guide, desktop](../artifacts/evidence/phase-start-0011/phase-guide-1280.png) · [narrow](../artifacts/evidence/phase-start-0011/phase-guide-390.png)

## Independent review: review-complete-0014

- Commit: `1cfa1a9af621b3fb9958afddb0e7f5c43f9c9859`
- Verdict: **FAILURE**. F-1 is open: the diff check reports added blank lines at EOF in ten Markdown files. No findings are resolved yet.
- Checks: diff check exited 2; 38 policy tests and 6 documentation tests passed.
- Records: [Review artifact](../artifacts/reviews/review-review-result-1393cdb4-6af3-409b-a6ac-fd88df892dbb.md), [review result](../events/review-result-1393cdb4-6af3-409b-a6ac-fd88df892dbb.yaml), [phase completion](../events/review-complete-0014.yaml).
- Merge status: not integrated.


## Fix: fix-complete-0016

Commit `435407540699cf8f9b3d924793c875b4e3733244` removes extra blank lines at the ends of the ten Markdown files in F-1. The prior verdict applies only to the old commit. The fix awaits review. Nothing has been integrated.

- [Changed files and checks](../artifacts/snapshots/pr-draft-fix-result-9f1bfeeb-9918-4724-9783-571c438cd4f1.md)
- [Fix result](../events/fix-result-9f1bfeeb-9918-4724-9783-571c438cd4f1.yaml)
- [Fix completion](../events/fix-complete-0016.yaml)



## Independent review: review-complete-0018

- Commit: `435407540699cf8f9b3d924793c875b4e3733244`
- Verdict: **FAILURE**. F-1 is resolved. STD-1 (Tern link recovery) and SPEC-1 (Claude Code review limit) block integration.
- Checks: the frozen diff check, 38 policy tests, and 6 documentation tests passed. Prior rendering evidence remains applicable through production compiler equivalence; no repeat browser run.
- Records: [Review artifact](../artifacts/reviews/review-review-result-54fbb41c-afa8-492d-ba53-d7513aee06ee.md), [review result](../events/review-result-54fbb41c-afa8-492d-ba53-d7513aee06ee.yaml), [phase completion](../events/review-complete-0018.yaml).
- Merge status: not integrated.
