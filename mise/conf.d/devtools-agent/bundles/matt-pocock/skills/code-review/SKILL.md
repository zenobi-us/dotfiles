---
name: code-review
description: Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes — Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/PRD asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to "review since X".
user-invocable: true
---

## Language

All agent-authored prose MUST follow **ASD-STE100 Simplified Technical English**. Apply it to questions, explanations, recommendations, issue text, reports, handoffs, and procedures.

- Use short, complete sentences and active voice.
- Use one term for one meaning.
- Put conditions before commands.
- Use imperative sentences for procedures.
- Keep code, identifiers, commands, quoted text, product names, and exact domain terms unchanged.
- Use the `iso-24495-1` skill for the full rule set.

Two-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Standards** — does the code conform to this repo's documented coding standards?
- **Spec** — does the code faithfully implement the originating issue / PRD / spec?

Both axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings.

Before resolving workflow artifacts, follow
[ALIGNMENT-ROOT.md](../../ALIGNMENT-ROOT.md). Repository source, ordinary
`docs/` and `specs/`, and Git history remain repository-root relative.
`docs/agents/`, `tracker/`, and `workflows/` use the active alignment root.

Use `reading-and-writing-tickets` for ticket reads, issue-reference resolution, tracker paths, and review comments. If required tracker configuration is missing, report the missing path. Do not create setup scaffolding.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point — a commit SHA, branch name, tag, `main`, `HEAD~5`, etc. If they didn't specify one, ask for it.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base). This compares committed changes only. Add `git diff --cached` for staged changes and `git diff` for unstaged changes when reviewing work in progress. Also note the list of commits via `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here — not inside two parallel sub-agents.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.) — resolve and read through `/reading-and-writing-tickets`.
2. A path the user passed as an argument.
3. A PRD/spec file under repository-root `docs/` or `specs/`, or an initiative
   spec resolved through the `agent-core:shared-context` skill for `<ID>`.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Anything in the repo that documents how code should be written, such as `CODING_STANDARDS.md` or `CONTRIBUTING.md`.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below — a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation — and, like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name** — a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code** — the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy** — a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps** — the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession** — a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches** — the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery** — one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change** — one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality** — abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains** — long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man** — a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest** — a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Spawn both sub-agents in parallel

Use the verified `muxer-subagents` launch path for both axes. Read its model-runtime reference and resolved muxer and agent contracts first.

Before launch, probe the caller's exact live runtime identity. In a released worker, read the accepted release for `sessionMetadata().runId` through `runtime/selection.ts`. Use only its agent, version, session, and instance. Probe that activation at the released revision. A generic runtime tag can name a different activation.

Run this skill's absolute `scripts/prepare-review.ts` with `--repository <designated-context-checkout> --runtime '<exact-live-owner-json>' --output <unique-selection-file>`. For implementation-local review, also pass `--local`. An independent review worker inherits its already verified review model. Local and standalone review resolve review policy from the designated context checkout. Neither uses agent startup defaults.

Pass that selection file explicitly as `--selection-file` to both `muxer-subagents` router launches. Allocate two fresh reviewers, Standards and Spec, with separate caller-approved report targets. Keep each report as prose in the caller's result contract. Never reuse the phase result target for an axis. Verify both released reviewer models before accepting their reports. Generic launch without selection, native default-based subagents, and model fallback are not supported alternatives.

Preserve the five-active-child limit and maximum depth of two. Reserve two available direct-child slots before launching both axes. If depth, capacity, or verified selection is unsupported, report the exact blocker and preserve the source. Do not silently change models or run an axis in the caller.

Wait, validate, acknowledge, observe owned resources, and close each reviewer through the muxer contract. These reviewers do not execute worktree phases or launch another phase worker.

**Standards sub-agent prompt** — include:

- The full diff command and commit list.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full — the sub-agent has no other access to it.
- The brief: "Report — per file/hunk where relevant — (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any baseline smell you spot: name it and quote the hunk. Distinguish hard violations from judgement calls — documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything tooling enforces. Under 400 words."

**Spec sub-agent prompt** — include:

- The diff command and commit list.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Read [Review storage boundaries](references/contracts.md) before aggregation or persistence. Use its [example](examples/aggregation.md).

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings — the two axes are deliberately separate (see _Why two axes_).

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes — that's the reranking the separation exists to prevent.

### 6. Persist the review

Keep one review body. The body remains prose; worktree owns receipt fields and result-delivery owns transport. Do not version the body or copy receipt definitions here.

- In a worktree workflow, return the complete review to the worktree review
  playbook. It writes one immutable artifact under
  `artifacts/reviews/review-<receipt-id>.md`. Then ask
  `/reading-and-writing-tickets` to append only the verdict, reviewed commit,
  timestamp, and artifact link to the ticket.
- Without a worktree workflow, ask `/reading-and-writing-tickets` to store the
  complete review once as a native tracker comment. For local Markdown, append it
  under `## Comments`.

The review body MUST include the ticket reference, tracker path or URL, branches,
reviewed commit, scope, validation, both axis reports, verdict, and timestamp.
Do not create a second review file.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.

## Context resolution

Before reading or writing workflow or domain artifacts, use the
`agent-core:shared-context` skill from the repository root. Use the root that the
skill resolves as `ALIGNMENT_ROOT`. Use the repository root for source code and
ordinary project files. Use that skill to resolve tracker, workflow, source, and
ADR targets. Do not derive an alignment path by hand. Apply the skill's publishing
procedure after a shared-root write.


