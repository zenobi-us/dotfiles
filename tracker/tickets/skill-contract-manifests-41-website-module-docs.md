---
schemaVersion: tracker-ticket/v2
id: skill-contract-manifests-41-website-module-docs
title: Define the website module docs.json contract
type: task
triage: ready-for-agent
work_status: "completed"
blocked_by: []
parent: skill-contract-manifests
sequence: 41
---

## What to build

Define the contract for each module's authored `docs.json` in the documentation website. Use `docs/website/src/lib/module-files.ts` and its schema as the authority for what the website reads. Keep the definition with the website; do not duplicate it in the website-documentation skill.

## Acceptance criteria

- [ ] Specify the contract identifier, supported input shape, and compatibility rule for existing unversioned manifests. Distinguish this input from page frontmatter and compiled page metadata.
- [ ] Trace which components read or write the format. Declare only the observed roles. A skill that describes the format does not necessarily produce it.
- [ ] Exercise the website reader on an existing valid module and a rejected input. Keep its path-containment checks. Verify that reading and contract resolution leave authored manifest bytes unchanged.
- [ ] Resolve the authoritative definition through the public skill-contracts command for each declared skill consumer. Document one reproducible example for the [coverage ticket](skill-contract-manifests-18-manifest-coverage.md).

Do not stamp or migrate existing modules, change website rendering, or change skill installation as part of this ticket.

## Comments

Source: [attempt 4 coverage assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/assessment.json), `owner_requests`.

- 2026-12-22T00:06:26.205Z — Review SUCCESS. Commit `d872fa39b055094f2775d4203b5dd251b45fe0fc`, tree `64adbea76f57c7594c3cb5d533a7f4fdb8c2c14a`. [Review artifact](../../workflows/skill-contract-manifests-41-website-module-docs/artifacts/reviews/review-review-result-9b12401a-2462-43fa-9790-e61790a84607.md).
