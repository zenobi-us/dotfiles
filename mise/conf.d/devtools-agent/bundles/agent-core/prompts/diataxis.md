---
description: Clarify a request, analyse it, and present a Diátaxis HTML report with optional shared-context publication.
argument-hint: "<request>"
---

# Diátaxis report

## Request

$ARGUMENTS

Treat the text after `/diataxis` as the request, whether the caller names it
`ARGUMENTS` or `USER_REQUEST`. Use the supplied text, not shell expansion.
If the request is empty or contains only an unresolved placeholder, ask for the
subject and wait. Do not invent a subject from unrelated conversation.

## 1. Clarify scope

Read the supplied files, URLs, and relevant conversation first. Identify the
subject, primary audience, desired outcome, and boundaries.

If a missing detail would change the analysis, ask focused questions and wait
for the answers. Otherwise, state the scope and assumptions and proceed.
Keep implementation, deployment, and publication outside the analysis scope
unless the user explicitly requests them.

Completion: the scope identifies what the report must explain and what it excludes.

## 2. Analyse the request

Load `explain` for its Diátaxis content model and `html-artifact` for HTML
construction and delivery. Load the relevant domain skills and plain-language
skills. Follow the host agent's research and delegation rules.

Trace relevant local code when the request concerns a repository. Use primary
sources for external claims. Cite exact file paths, symbols, or URLs. Separate
verified facts, interpretations, assumptions, and unresolved questions.
Resolve conflicting evidence before drafting, or describe the conflict.

Use the four distinct documentation types from `explain`:

- **Tutorial:** A guided path to one small result, with prerequisites.
- **How-to guide:** Goal-based instructions, with conditions and recovery steps.
- **Reference:** Exact terms, interfaces, commands, options, and limits for lookup.
- **Explanation:** The model, reasons, trade-offs, and constraints.

Keep each type separate. If a type cannot support useful content for this
subject, explain the limit in that section. Do not invent executable steps or
claim that examples were tested when they were not.

Completion: the evidence covers the agreed scope, with gaps clearly identified.

## 3. Build and present the HTML report

Use `html-artifact` as the output workflow. Apply the target repository's
`DESIGN.md` and `UI_FOUNDATION.md` when present. These rules override generic
visual defaults in `explain`. Use its Diátaxis model, not its separate rendering
pipeline. Choose visuals only when they clarify the subject.

Create one standalone HTML report at the user's requested path, or use the
`html-artifact` output convention. Keep the draft local until publication is
approved. Include the scope, assumptions, four Diátaxis sections, clickable
sources, evidence limits, and relevant next actions. Provide section navigation
and accessible headings, links, and visuals.

Open the report with an available browser skill. Check desktop and mobile
layouts, section links, citations, and overflow. Fix observed defects. If a
browser check is unavailable, state which checks remain unverified.

Present the report with a clickable local link and a short description of its
scope and evidence limits. Report only checks that actually ran.

Completion: the HTML report exists, the user can open it, and verification
results or limitations are explicit.

## 4. Offer shared-context publication

After presenting the report, ask: "Publish this report through shared context?"
Wait for approval. A request for a report alone does not authorize publication.

If approved, load `shared-context`. Resolve the report's record kind and target
before choosing a destination. Read its layout and publishing procedures.
Publish the report and required assets through that route. Preserve authored
content, update any required index, and follow its commit, push, and access rules.
Use `artifact-shares` only if the shared-context publishing procedure calls for
it and the user approves the required external operation.

Return the resolved reference. Return a remote link only after a successful push
and access-boundary check. If the store is local-only or publication fails, keep
the local report and state that no remote publication occurred.

