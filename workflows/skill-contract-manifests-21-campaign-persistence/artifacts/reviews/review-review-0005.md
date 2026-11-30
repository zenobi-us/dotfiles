# Campaign persistence review

Review the frozen campaign owner changes for the parent maintainer. Date: 2026-11-30T08:51:20.949Z.

## Overview

Verdict: FAILURE. Standards has one P1 finding. Spec has one P1 and two P2 findings. The P1 reports identify the same defect independently; there are three distinct defects. Fix the findings before a fresh review. Existing tests pass but do not cover these boundaries.

[Scope](#scope) · [Standards](#standards) · [Spec](#spec) · [Validation](#validation) · [Reproduction commands](#reproduction-commands) · [Handoff](#handoff)

## Scope

- **Ticket/backend:** tracker/tickets/skill-contract-manifests-21-campaign-persistence.md / local-markdown.
- **Canonical specification:** tracker/initiatives/skill-contract-manifests/index.md.
- **Source branch:** feature/skill-contract-manifests-21-campaign-persistence.
- **Base branch:** master.
- **source_commit:** 0e94094fd2a33de6396b4954f08f3f1ef0a550cc.
- **source_tree:** 34373908b916dce2e2ca700cdd35254a89a4e9fe.
- **review_base_commit:** 492ad060f650a47d48d0f1b3962df5f6ab0655aa.
- **UTC timestamp:** 2026-11-30T08:51:20.949Z.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- **changed_scope:** ["mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"].
- **affected_contracts:** ["ttrpg-campaign/v1","ttrpg-campaign/v2","skill-contract-manifest/v1","shared skill-contracts UpgradeOwner safeUpgrade API","campaign HTML comment and START/END delimiter privacy boundary"].
- **integration_checks:** [{"argv":["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts"]},{"argv":["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"]}].

Diff command: `git diff 492ad060f650a47d48d0f1b3962df5f6ab0655aa...0e94094fd2a33de6396b4954f08f3f1ef0a550cc`.
Commits: 0b00bb24 (feat saves), 0e94094f (docs usage). The twelve changed files are the manifest, three contract definitions/procedures, two examples, three scripts, SKILL.md, session-management.md and CHANGELOG.md.

Read the canonical ticket, complete initiative, owner-request-4 assessment, implementation-0002, start-complete-0003, review-start-0004 and current draft snapshot. Read CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md and the ADR index. The only listed ADR concerns Pi Ink and does not apply. All findings use NO ADR.

## Standards

### Independent axis report

Run c879bc84-fb6f-4bf8-bc76-19b8c2041715 reviewed Standards independently. Its verified transport hash is 7ac5008c9e255caf5c32a76bc15f7d621998eb21b05a5f34da1e28fa1e0b6aa5.

One blocking privacy finding. Static inspection only; no tests, builds, lint or formatters ran. No source, config, tracker or workflow artifacts changed. No optional smell findings.

### S-001 — P1 — Select the validated title

NO ADR. Location: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:21](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L21); validation accepts the input at lines 38 and 42.

The owner validates one title ending in `- Session Summary`, but playerView selects the first arbitrary level-one heading. Unknown header content can precede the valid title. The player projection then displays that unknown heading, not the campaign title.

The owner definitions at campaign-v1.json:8,16 and campaign-v2.json:8,16 reserve unknown content for the game master (GM). This is a hard privacy violation, not a heuristic smell. It blocks completion because an accepted save can reveal private authored information during a default reload.

Observed: both v1 and v2 fixtures with `# GM-only secret: the mayor is a vampire` before the valid title returned exit 0. Their public output began with that secret. Their bytes stayed unchanged.

Required change: select the same exact visible campaign-title pattern that validation accepts. Exclude unrelated header headings. Add a consumer-visible regression for both supported inputs. Validation command: run the header case under Reproduction commands, then the existing campaign.test.ts command. Expect the real campaign title and no secret.

## Spec

### Independent axis report

Run d3879398-a4d8-4bed-83a3-63b926c12b42 reviewed Spec independently. Its verified transport hash is 2510c356af90f5f74cd535ccca5e4885b867aa405dd5696366ceb993df7191b9.

Two findings. Source-only review of the frozen diff. No tests, builds, linters or formatters ran.

P1 — campaign-owner.ts:21,41–42. The player projection selects the first arbitrary level-one heading, while validation only counts headings ending in - Session Summary. Prepending # GM secret: the duke is the assassin to an otherwise valid example therefore passes validation and prints that secret instead of the campaign title. This violates the ticket requirement: "Verify hidden state is not leaked" and campaign-v2.json:16: "All remaining sections and unknown content are GM-only." Select the exact validated campaign title, not the first heading. Validation: prepare that fixture as $tmp/leak.md, then run TTRPG_CAMPAIGNS="$tmp" mise exec -- bun "$skill/scripts/campaign.ts" read leak. Assert the canonical title appears and the secret does not.

P2 — campaign.ts:5–6 and campaign-owner.ts:2. The new commands import shared code through repository-relative paths outside this skill. The documented package consumer (SKILL.md:24; package.ts:10) archives only the ttrpg-gm directory. An extracted standalone package cannot resolve these imports, so campaign creation, reads and updates cannot start. This violates: "Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers." Resolve and package the required shared runtime, or provide a supported installed-runtime lookup; keep one shared validator. Validation: package this skill, extract it outside the repository, then run mise exec -- bun "$unpacked/ttrpg-gm/scripts/campaign.ts" --help and a create/read round trip.

These are static reproduction paths, not executed results. No ADR applies.

### P-001 — P1 — Player reload leaks unknown header content

NO ADR. Location: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:21](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L21) and lines 41–42.

The ticket requires: “Verify hidden state is not leaked”. The default reader accepts and exposes an unrelated private heading before the campaign title. The runtime reproduction and exact leaked value are recorded in S-001. This independently violates Spec and blocks safe player reloads.

Required change: use the validated title selector and keep unknown header content private. Validation command: run the header case below for both v1 and v2. Expect successful reads without the private heading. Preserve full GM output and save bytes.

### P-002 — P2 — Isolated skill archives cannot start owning commands

NO ADR. Location: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts:5](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts#L5)–6; campaign-owner.ts:2 also assumes the external shared layout.

The ticket requires: “Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers.” SKILL.md:24 retains the .skill package consumer. package.ts:10 archives only ttrpg-gm. The new static imports require agent-core files outside that archive. An extracted standalone skill cannot start any new campaign command, including --help.

Observed: an archive built with the existing package tar arguments extracted successfully outside the repository. `mise exec -- bun <extracted>/ttrpg-gm/scripts/campaign.ts --help` exited 1: `Cannot find module '../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts'`.

The package CLI itself first rejected the existing source directory at its unchanged Bun.file(source).exists() check. That pre-existing issue is not a finding. The direct tar reproduction isolates the newly added dependency failure and uses the exact packaging inclusion boundary.

This blocks the supported package consumer from saving or reloading campaigns. Required change: install/package the shared runtime through a supported dependency mechanism, or resolve it through a documented installed-runtime lookup. Retain one shared validator; do not create a second implementation. Validation command: run the archive case below, then perform create/read/update in the isolated installation. Expect --help and campaign operations to work without the repository layout.

### P-003 — P2 — Prose containing schema: is misread as identity

NO ADR. Location: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:28](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L28)–30; the replacement guard repeats this issue at line 94.

The ticket requires: “Preserve authored narrative, hidden information, safety settings, and unrelated fields during supported updates.” The initiative exempts ordinary prose from unnecessary contract identity. The owner definitions keep unknown narrative opaque.

Identity detection scans every substring matching `(?:schemaVersion|schema)\s*:`. Appending ordinary GM narrative `The temple schema: seven doors surround a pit.` makes both otherwise-valid versions unreadable and unmodifiable. This sentence is not a schema field. V1 is treated as an unknown explicit identity; v2 is treated as mixed identity.

Observed: read and update each exited 1 for both versions. Rejection preserved bytes, but valid authored prose prevented the owning operations. This blocks the advertised opaque-content compatibility boundary.

Required change: distinguish actual identity declarations from narrative text, using a defined field boundary. Apply the same rule to update text. Continue rejecting real unknown and mixed identifiers. Validation command: run the prose case below, then read and update a campaign containing that sentence. Expect successful operations, preserved narrative, and unchanged rejection of actual unknown/mixed fields.

## Validation

All source-bound commands ran in /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence, against commit 0e94094fd2a33de6396b4954f08f3f1ef0a550cc and tree 34373908b916dce2e2ca700cdd35254a89a4e9fe. Campaign roots were temporary. No personal campaigns were used.

- **Existing command regressions:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts` exited 0. Observed 2 pass, 0 fail, 208 assertions. Ran once.
- **Manifest validation:** `/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm` exited 0. Produces only v2; accepts v1 and v2. Both definitions and the upgrade procedure resolved.
- **Historical resolution:** the same router with `resolve --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm --contract ttrpg-campaign/v1` exited 0.
- **Current resolution:** the same router with `resolve --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm --contract ttrpg-campaign/v2` exited 0.
- **Actual owning commands:** v1/v2 private reads returned exact original bytes. Public reads passed for ordinary examples. Authorized Location updates succeeded and changed only that field, plus the declared v1 identity prefix. Creation from the v1 draft succeeded.
- **Rejected operations:** unknown v99, mixed identity and malformed PC delimiters each rejected read, update and upgrade with exit 1. Every source remained byte-identical.
- **Boundary probes:** header leakage, isolated archive startup failure and false narrative identity rejection reproduced as described above.
- **Code intelligence limit:** LSP reference lookup could not initialize because the workspace has no valid TypeScript installation. No dependencies were installed to repair it. Actual source imports and the shared upgrade implementation were inspected directly.

Current-base compatibility was checked at master 75815dbce71a511c874d9f8bd735dd7c20a714bc. Changes since review_base_commit contain only review-start receipts for tickets 19, 21 and 22. Shared upgrades.ts blob is 04dfb74c475bb3c9227cb4fb2732511ab0e27f96 on both source and current base. Shared contracts.ts blob is 4d4fc99a206350051eb7fa5027046afb43e88f5b on both. No shared runtime interface drift was observed. This is not a merged-candidate acceptance claim.

The inspector found valid history and the exact clean frozen source. Its ownership result was unknown; the assigned handoff provides the verified parent ownership and review authorization. No retry, takeover, claim transfer or phase restart occurred.

## Reproduction commands

From the frozen source checkout, save this throwaway script as /tmp/campaign-review-repro.ts. It uses mq with the required import for local Markdown fixtures. Each case asserts the corrected behavior and fails on this source. Run the selected command separately; a failed first version ends that script early. The independent review also exercised both versions separately.

```sh
CASE=header mise exec -- bun /tmp/campaign-review-repro.ts "$PWD/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
CASE=archive mise exec -- bun /tmp/campaign-review-repro.ts "$PWD/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
CASE=prose mise exec -- bun /tmp/campaign-review-repro.ts "$PWD/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
```

```ts
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
const skill = resolve(process.argv[2]);
const root = await mkdtemp("/tmp/campaign-review-repro-");
const run = (...args) => Bun.spawnSync([process.execPath, skill + "/scripts/campaign.ts", ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
try {
  if (process.env.CASE === "archive") {
    const archive = root + "/ttrpg-gm.skill";
    for (const argv of [["tar", "-czf", archive, "--exclude=.git", "--exclude=__pycache__", "--exclude=node_modules", "-C", resolve(skill, ".."), "ttrpg-gm"], ["tar", "-xzf", archive, "-C", root]]) {
      if (Bun.spawnSync(argv).exitCode !== 0) throw Error("tar failed");
    }
    const r = Bun.spawnSync([process.execPath, root + "/ttrpg-gm/scripts/campaign.ts", "--help"]);
    console.log(r.exitCode, r.stderr.toString());
    if (r.exitCode !== 0) throw Error("isolated owning command unavailable");
  } else {
    for (const version of ["v1", "v2"]) {
      const loaded = Bun.spawnSync(["mise", "exec", "--", "mq", "--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", 'import "github.com/harehare/okf.mq" | .', skill + "/examples/campaign-" + version + ".md"], { cwd: "/tmp" });
      if (loaded.exitCode !== 0) throw Error("fixture read failed");
      let text = loaded.stdout.toString();
      text = process.env.CASE === "header" ? text.replace("# Ash Harbour - Session Summary", "# GM-only secret: the mayor is a vampire\n\n# Ash Harbour - Session Summary") : text + "\n## GM Notes\nThe temple schema: seven doors surround a pit.\n";
      await writeFile(root + "/probe.md", text);
      const r = run("read", "probe");
      console.log(version, r.exitCode, r.stdout.toString());
      if (r.exitCode !== 0 || r.stdout.toString().includes("GM-only secret")) throw Error("campaign read boundary failed");
    }
  }
} finally { await rm(root, { recursive: true, force: true }); }
```

## Handoff

The two axis reports remain separate above. Both delivered axis-review/v1 results were verified and acknowledged. Their transport reports are ephemeral, not extra authoritative reviews. Their tabs were removed. Their owned processes were confirmed terminated. No services were started. The source remained clean at the frozen commit/tree after review and child closure. Temporary campaigns and archives were removed before publication.

Standards: 1 blocking finding, worst P1. Spec: 3 blocking findings, worst P1. No optional smell findings. Verdict: FAILURE. The parent owns tracker comments, commits, workflow views and phase completion.
