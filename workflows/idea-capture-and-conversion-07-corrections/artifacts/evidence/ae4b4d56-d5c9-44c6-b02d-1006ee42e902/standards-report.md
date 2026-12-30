---
description: Independent frozen-source standards review
title: Standards axis
type: Concept
---

# Standards axis

PASS with two nonblocking heuristic findings. No documented-standard violation found. NO ADR applies.

Source: 61e5fa48e7d6615a00bf97739ac0cde48e5ac25b. Tree: 3fade23af2ed7d1189f6206df8c922c5f7494b75. Review base: ca58923ef75afca4652e01116662ea4db841b633. Source worktree is clean.

Reviewed all 32 cumulative changed paths against review-inputs-0014.json and source-manifest.json cumulative_feature_paths; sets match exactly. Both automatic plugin metadata changes are included: 0.1.63→0.1.64 in the lock fix, 0.1.59→0.1.64 cumulatively. Standards sources: injected AGENTS.md, canonical context/domain documents, and owning skills, references, schemas and manifests. Canonical ticket: tracker/tickets/idea-capture-and-conversion-07-corrections.md.

Paths below share mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/.

STD-4 resolved at this source. agent-core/skills/skill-contracts/references/upgrades.md requires: “All artifact writers must honor the same lock”. record-locks.ts:15-18,48-49 canonicalizes ancestor identity. ideas.ts:57-58 and explorations.ts:88-89,109-110 acquire .lock then the artifact lock before fresh validation. coverage.ts:162-168 acquires the artifact lock exactly once through safeUpgrade for existing coverage, directly for initial coverage. No reentrant acquisition or reversed ordering found. Cleanup retains committed changes and approved provenance while reporting failure. Hooks remain pure; generic record-upgrade routing and adapter validation reject ideas.

- STD-2 — Low, nonblocking; possible Duplicated Code. corrections.ts:65-71 and destinations.ts:18-24 repeat “parseDocument(match[1])”, field deletion, serialization, untouched-body append and hashing. Consider one projection helper if these shapes evolve together. This is a judgment call, not a documented violation.
- STD-3 — Low, nonblocking; possible Feature Envy. ideas.ts:81-88 reaches through exploration records into “interview.conclusions” to inspect answer provenance. A narrow exploration-owner query could reduce representation coupling. This is a judgment call, not a documented violation.

Validation: checked commit/tree, clean status and exact path-set equality. Verified hashes and sizes of all 17 unique retained contention snapshots; inspected correction provenance and research-link bytes. Reviewed all 11 contention regressions and current coverage/grilling callers, including capture/research/grilling/to-spec/to-tickets playbooks. Tests and typecheck were not rerun; parent owns focused execution. Retained simulated contention evidence is not new human acceptance. No source or live fixture changed.
