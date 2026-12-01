# Campaign persistence review — attempt 3

## Verdict

FAILURE for a0d1887d776ebf1550754913a1de6507c1db1d07. All eight prior findings are resolved. Three new blockers remain: one Standards finding and two Spec findings. Passing command regressions do not resolve these blockers.

## Frozen scope

- Ticket/backend: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md; local-markdown.
- Specification: tracker/initiatives/skill-contract-manifests/index.md; original owner-request-4 in ticket-linked recovery owner evidence.
- Source branch: feature/skill-contract-manifests-21-campaign-persistence.
- Base branch: master.
- Source commit: a0d1887d776ebf1550754913a1de6507c1db1d07.
- Source tree: 098c6f500f5ea432ace3b0ad01d5dfed0176f467.
- review_base_commit: 11943db01baba50f41e608ce0e123af5682412f4.
- Timestamp: 2026-12-01T01:24:08.600Z.
- Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
- Publication/alignment checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- changed_scope: ["mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"].
- affected_contracts: ["ttrpg-campaign/v1","ttrpg-campaign/v2","skill-contract-manifest/v1","shared skill-contracts UpgradeOwner safeUpgrade API","campaign HTML comment and START/END delimiter privacy boundary","SKILL_CONTRACTS_ROOT installed shared-runtime lookup","ttrpg-gm .skill archive create/read/update commands"].
- integration_checks: [{"argv":["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts"]},{"argv":["mise","exec","--","bun","--install=fallback","mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"]}].

Reviewed the full three-dot diff and the direct owner-scoped diff from the frozen base to the frozen source. Both comparisons contain the same 13 owner files, 844 insertions and 18 deletions. Commit list: a0d1887d recovery; eb4bd735 safety fields; 964fd6f2 runtime; 4456c369 identity guidance; 56e5d423 identity; 6ec5219d title; 0e94094f usage; 0b00bb24 saves.

Changed paths:
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md

Read the canonical ticket, initiative, original owner-request-4, implementation-0002, fix-0014, fix-complete-0015, latest immutable draft, fix evidence, context map, glossary, domain instructions and ADR index. Fix evidence records implementation claims, not an independent verdict. The listed Pi Ink ADR is unrelated: NO ADR applies. Shared runtime remains read-only. No source, tracker, projection, test or configuration edits occurred.

## Standards

### Independent axis report

Standards review of the frozen 11943db0…a0d1887d diff, including the direct ttrpg-gm comparison. Source tree: 098c6f500f5ea432ace3b0ad01d5dfed0176f467.

Documented violation — P2: scripts/campaign-owner.ts:106–111 scans raw Markdown for section boundaries. Both contracts/campaign-v1.json:11,14 and contracts/campaign-v2.json:11,14 require opaque internal text and unknown comments. [INFERENCE] Adding a balanced private comment containing a line `## Private notes` before INTERNAL_STATE truncates the computed Current Situation range. Validation then rejects the otherwise complete save at lines 59–60. The same problem occurs when that heading appears inside INTERNAL_STATE. Required change: find visible section headings in an offset-preserving comment-masked view; retain original content for extraction and persistence.

Possible baseline smells: none worth reporting separately.

Validation: source inspection only. No edits, builds, tests, lint, formatters, or typecheck. The parent owns runtime verification and closure. No formal verdict.

Run 293892ae-f25f-4834-90a7-fc376dd01f00, terminal t2yh. Delivered payload SHA-256 9b235d42e3cd8e7ab123679bf174421dc10011d79ef1a8105ee8e4f5ad66823c. The payload's source_commit field mistakenly contains the frozen tree hash, not the commit. Its report names the exact frozen diff and tree. Preserve that metadata error rather than silently rewriting the immutable delivery. Main review independently inspected the exact source and exercised the finding below. This axis report is supporting prose, not a formal worktree verdict.

### S-003 — P2 — Ignore headings inside opaque comments

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:106–111, especially line 110; rejection at lines 59–60.

The ticket requires compatible historical readers and preservation of authored narrative and hidden information. Owner definitions campaign-v1.json:11,14 and campaign-v2.json:11,14 keep internal text and unknown comments opaque. sectionRange instead searches raw Markdown for the next level-two heading. A balanced private comment containing a line `## Private notes` before or inside INTERNAL_STATE truncates the computed Current Situation section. The owner rejects an otherwise complete campaign.

Observed independently on both v1 and v2: the control reads successfully; either comment-heading variant makes public read, GM read and upgrade exit 1. No content is printed and bytes remain exact. This is not a disclosure. It blocks supported campaign reload and conversion because opaque private text changes the structural interpretation.

Required change: determine visible section boundaries from an offset-preserving comment-masked view. Keep original bytes for extraction, authorized mutation and persistence. Continue rejecting actual visible duplicate/reversed/missing sections.

Reproducible validation: run the boundary script below. Its observed assertions document the current failure. After the fix, both comment variants must read and upgrade successfully while preserving all original authored bytes, adding only the declared v1 prefix where applicable.

## Spec

### Independent axis report

Source-only Spec review of the frozen campaign-persistence diff against ticket skill-contract-manifests-21-campaign-persistence and its initiative. Two findings: the resume guidance conflicts with the new privacy boundary, and the owning update command cannot refresh required Next Session Hooks. Inspected current/historical definitions, conversion, private/public readers, update preservation, recovery guidance, archive packaging and source regression scenarios. The archive entrypoint resolves the shared runtime through SKILL_CONTRACTS_ROOT; owner type-only imports do not create a runtime dependency on repository layout. No additional scope-creep finding. No builds, tests, lint, formatters, typecheck or campaign commands ran. Runtime verification and formal verdict remain with the main reviewer.

Run 222332e4-6f59-4d6d-96b4-f33b483312df, terminal t2yj. Delivered payload SHA-256 d99047f9275524db77f0e8d742e96ba61f0fdf934396dbfa411e7262ba81454b. Exact source_commit matches the frozen target. Its two findings remain separate from the Standards axis.

### P-006 — P1 — Align the resume template with the new privacy boundary

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md:164–194 (Campaign Resume Protocol; template starts at line 167).

The ticket requires “Verify hidden state is not leaked” and “Update the owning guidance and examples with the delivered behaviour.” The new definitions at campaign-v1.json:16 and campaign-v2.json:16 make everything except the visible header and Current Situation GM-only. The same updated reference tells the GM to present “Physical/mental from gauges”, companion “Trust + recent dynamic”, faction attitudes and a “Pending consequence about to trigger”. Those instructions derive the player resume from newly private sections instead of the validated player projection.

This is an inspected guidance conflict, not an observed CLI leak. [INFERENCE] Following that template after the documented private reload can disclose hidden gauges, relationship state or pending consequences. The default reader remains safe in the executed scenarios. The mismatch blocks the declared privacy boundary at the real GM guidance consumer. It is in scope because this change establishes that boundary and routes resume to this exact reference; the old prose cannot remain contradictory.

Required change: build player resumes only from independently validated public recap content or the owning player projection. Remove instructions to disclose private gauges, trust, faction state and pending consequences. Keep private reload material out of the response. Do not merely weaken the declared privacy rule to accommodate the old template.

Reproducible validation: inspect Campaign Resume Protocol through mq. Walk a synthetic save with private gauge/relationship/pending-consequence markers through private reload and default read. The response template must be satisfiable from the latter only. This review inspected that template and proved the owning public reader omits private state; no live GM response was executed.

### P-007 — P2 — Allow authorized saves to refresh next-session hooks

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:98; target routing at lines 123–128. Guidance: session-management.md:148–152 (On Session End) and persisted Next Session Hooks section.

The ticket requires “Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers.” Next Session Hooks is a required persisted section in both owner definitions and examples. Session-end guidance now requires the owning create or update command, and SKILL.md forbids direct file rewrites. However, the update whitelist has no target for Next Session Hooks. Create is exclusive. Consequently, a normal authorized session save cannot refresh this required campaign state after creation.

Observed independently on valid v1 and v2 controls: update with section “Next Session Hooks” exits 1 and preserves bytes. The whitelist rejects before selected-range matching. This is not stale-content rejection. Other scoped updates work. This omission blocks the documented save/resume workflow; persisted hooks stay at their creation values unless users bypass the owning command.

Required change: provide an expected-content-checked bounded update for Next Session Hooks. Preserve subsequent unknown sections, comments and all unrelated bytes. Document the supported target. Validate the changed hooks through actual owning update and GM reload; retain stale-request and byte-preservation rejection.

Reproducible validation: run the hooks cases in the boundary script below. After the change, authorize a replacement of the exact old hooks, reload the new value, and verify every byte outside that range (plus v1 identity) remains unchanged.

## Prior finding dispositions

| ID | Disposition on this exact source | Independent exercised evidence |
| --- | --- | --- |
| S-001 | Resolved | V1/v2 public reads select the validated Session Summary title and omit PRIVATE-TITLE; GM reads and bytes remain exact. |
| P-001 | Resolved | Same public/private owning reads verify this separately reported title-privacy finding. |
| P-002 | Resolved | Actual package.ts package creates the extracted archive. Extracted create/read/update/upgrade work outside the repository using installed SKILL_CONTRACTS_ROOT. Missing, empty, relative and nonexistent runtime paths reject safely. |
| P-003 | Resolved | Opaque schema/schemaVersion prose remains readable and survives authorized updates; unknown/mixed declarations reject without byte changes. |
| S-002 | Resolved | Opaque adult-mode notes do not override the selected header and SETTINGS values during v1/v2 read, update or upgrade. |
| R-001 | Resolved | False→true→false updates change exactly the two actual adult-mode values and retain earlier misleading GM notes and unrelated private state. |
| P-005 | Resolved | Duplicate-producing Lines/Veils updates and pre-existing duplicates reject; valid scoped safety updates remain readable and preserve unknown lore fields. |
| P-004 | Resolved | Corruption instructions now retain recovered sections privately. Synthetic corrupt-save/private-draft/public-response walkthrough preserves the source and excludes private markers. No live GM execution claimed. |

The old review artifacts remain unchanged and their verdicts apply only to their original commits. P-006 is a distinct resume-template conflict, not a reopening of the corrected corruption fallback.

## Acceptance coverage

| Criterion | Result |
| --- | --- |
| Independently consumed structure, delimiters, reader and authoritative definition | Implemented in owner contracts and adapter; S-003 breaks opaque-comment compatibility. |
| Actual create/read/authorized update and historical readers | V1/v2 owning commands exercised; P-007 leaves required hooks without an update operation. |
| Narrative, hidden information, safety settings, unrelated-field preservation | Exact byte comparisons pass for exercised supported updates and rejection paths; S-003 rejects opaque private headings. |
| Real save/reload; hidden-state and rejection safety | Executed command paths pass, including extracted archive; P-006 leaves contradictory player-facing resume guidance. |
| Independent produces/accepts and public definition resolution | Public validate and resolve pass. Produces v2 only; accepts unversioned historical v1 and current v2. |
| Guidance/examples reflect behavior; prose/assets exempt | Contracts and examples match executed ordinary command paths. P-006 and P-007 remain. Tar assets and ordinary prose receive no invented campaign identity. |

## Verification and limits

All source checks bind to a0d1887d776ebf1550754913a1de6507c1db1d07 / 098c6f500f5ea432ace3b0ad01d5dfed0176f467. Both source-only axes completed before the scoped suite, manifest checks and targeted owning-command scenarios. No personal saves were used.

- Scoped suite ran once: exit 0; 7 pass, 0 fail, 524 assertions.
- Public source manifest validate ran once: exit 0. Public v1 and v2 resolve each exited 0.
- Independent command smoke: exit 0; 126 recorded command executions. Assertions check persisted bytes, private/public separation, authorization-shaped updates, stale and unsupported requests, current and historical conversion, unsafe/unknown/mixed/malformed rejection, package extraction, installed runtime dependency failure, and private recovery.
- Targeted boundary reproduction: exit 0; 16 command executions. The harness explicitly asserts the observed blocker consequences (12 comment-heading rejections, 2 valid control reads and 2 unsupported-hook updates). A zero harness exit is not product acceptance.
- Recovery walkthrough uses synthetic malformed sources and separately validated local reconstruction. It proves CLI refusal and projection separation, not a generated live GM response. Resume disclosure remains INFERENCE.
- Known unavailable TypeScript LSP was not retried. No static typecheck is claimed.
- Observed base advancement from the frozen base changes only workflow events/projections, not owner or shared-runtime source. The source checkout and designated publication checkout share the real common Git directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. No merged-candidate validation, merge, rebase, push, staging or ticket completion is authorized or claimed.
- Supplied cross-initiative observation has no direct blockers, proposed reservations or scope overlaps. Historical-root inventory remains incomplete; unknown scopes are not compatibility proof. Required integration checks remain the source-scoped suite and public manifest validation, to run against any later integration candidate.

## Auxiliary lifecycle

Both reports were read through result-delivery and their hashes acknowledged. Both fresh axis terminals were killed and removed only after result collection. Desktop inspection confirms their tabs are absent; the main review terminal remains open for parent closure. No services were created. Both axis process registries independently report confirmed shutdown.

```json
[
  {
    "axis": "Standards",
    "run_id": "293892ae-f25f-4834-90a7-fc376dd01f00",
    "context": "/var/home/zenobius/.local/state/result-delivery/runs/293892ae-f25f-4834-90a7-fc376dd01f00/context.json",
    "terminal": "t2yh",
    "acknowledged_sha256": "9b235d42e3cd8e7ab123679bf174421dc10011d79ef1a8105ee8e4f5ad66823c",
    "schemaVersion": "muxer-resources/v2",
    "runId": "293892ae-f25f-4834-90a7-fc376dd01f00",
    "observedAt": "2026-12-01T01:23:32.624Z",
    "processes": [
      {
        "pid": 50946,
        "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
        "startTicks": "17702445",
        "command": "omp",
        "parentPid": 50076,
        "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
        "state": "stopped"
      },
      {
        "pid": 60402,
        "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
        "startTicks": "17710418",
        "command": "python",
        "parentPid": 50946,
        "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
        "state": "stopped"
      }
    ],
    "shutdown": "confirmed"
  },
  {
    "axis": "Spec",
    "run_id": "222332e4-6f59-4d6d-96b4-f33b483312df",
    "context": "/var/home/zenobius/.local/state/result-delivery/runs/222332e4-6f59-4d6d-96b4-f33b483312df/context.json",
    "terminal": "t2yj",
    "acknowledged_sha256": "d99047f9275524db77f0e8d742e96ba61f0fdf934396dbfa411e7262ba81454b",
    "schemaVersion": "muxer-resources/v2",
    "runId": "222332e4-6f59-4d6d-96b4-f33b483312df",
    "observedAt": "2026-12-01T01:23:42.012Z",
    "processes": [
      {
        "pid": 51169,
        "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
        "startTicks": "17702522",
        "command": "omp",
        "parentPid": 50343,
        "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
        "state": "stopped"
      },
      {
        "pid": 61076,
        "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
        "startTicks": "17713128",
        "command": "python",
        "parentPid": 51169,
        "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
        "state": "stopped"
      }
    ],
    "shutdown": "confirmed"
  }
]
```

## Consumed durable inputs

These are provenance/evidence, not inherited verdicts. Existing receipt/snapshot/evidence bytes were read, not rewritten.

```json
[
  {
    "kind": "receipt",
    "ref": "events/review-start-0016.yaml",
    "sha256": "c5041e0b97d6b3c427105987bcb4bb37e4c58b860f25d9d58c4b1e27eb3163d8",
    "bytes": 5336,
    "media_type": "application/yaml"
  },
  {
    "kind": "receipt",
    "ref": "events/fix-0014.yaml",
    "sha256": "429b09c67a63d98e8e11d25453dfda80867822f6195d8efbd2f8581a243a8628",
    "bytes": 10883,
    "media_type": "application/yaml"
  },
  {
    "kind": "receipt",
    "ref": "events/fix-complete-0015.yaml",
    "sha256": "8aaf165adaea5f95a45c7590e1cbaae3e809164b4f07390bf98dd92157cda960",
    "bytes": 9803,
    "media_type": "application/yaml"
  },
  {
    "kind": "receipt",
    "ref": "events/implementation-0002.yaml",
    "sha256": "9014f82eb6953afb423abf8ce7bea7b5b58b506f89a866d9c0c8830318c44f32",
    "bytes": 14151,
    "media_type": "application/yaml"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/snapshots/pr-draft-fix-0014.md",
    "sha256": "faddfd9ac0c6fd9d6504120690dabf73dd3bbb2671c1a6840057b0320fc5e65b",
    "bytes": 5475,
    "media_type": "text/markdown"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0014/validation.json",
    "sha256": "a6c997f63c0ec68d7b32f9a260d2de34677edc4cc69409985267a6c7e661d007",
    "bytes": 45095,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0014/command-smoke.json",
    "sha256": "85ccff7186df00121fb3997ef0bfc9302d824e5e1c6ed0d7a1b59fefa1223079",
    "bytes": 170942,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0014/auxiliary.json",
    "sha256": "f3a5e1d0a6978ca6310c38f01d390d48b668fbe45b96c2189151c34b4842a26f",
    "bytes": 5073,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/parent-fix-smoke-0015.json",
    "sha256": "f4f7d39e95fdcd7b272590271c72864ab4861fdf71d7f7da54bdfe02951cd915",
    "bytes": 57869,
    "media_type": "application/json"
  }
]
```

## Reproduction scripts

Temporary scripts and fixtures were outside source/workflow and removed after proof. To reproduce, create the following scripts under /tmp and run with the frozen source path shown above. All Markdown access uses mq with explicit formats and the required okf.mq import.

### General owning-command smoke

Command: `mise exec -- bun /tmp/campaign-review3-smoke.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence` (cwd /tmp).

```ts
import {mkdtemp,readFile,writeFile,mkdir,rm,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=process.argv[2], skill=source+'/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm';
const root=await mkdtemp('/tmp/campaign-review3-');
const logs:any[]=[]; const checks:string[]=[];
const runtime='/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts';
let cli=skill+'/scripts/campaign.ts';
const env:any={...process.env,TTRPG_CAMPAIGNS:root+'/saves',SKILL_CONTRACTS_ROOT:runtime};
await mkdir(env.TTRPG_CAMPAIGNS);
function run(argv:string[],expected=0,e=env){const p=Bun.spawnSync(argv,{cwd:root,env:e});const r={argv,cwd:root,exit_code:p.exitCode,stdout:p.stdout.toString(),stderr:p.stderr.toString()};logs.push(r);assert.equal(p.exitCode,expected,JSON.stringify(r));return r;}
const cmd=(args:string[],expected=0,e=env)=>run([process.execPath,'--install=fallback',cli,...args],expected,e);
const mqargs=['mise','exec','--','mq','--allow-http-import','--lockfile','/tmp/campaign-review3-smoke-mq.lock','-I','raw','-F','raw','import "github.com/harehare/okf.mq" | .'];
function markdown(path:string,text:string){const p=Bun.spawnSync([...mqargs,'--no-clobber','-o',path],{cwd:root,stdin:Buffer.from(text)});assert.equal(p.exitCode,0,p.stderr.toString());}
function readMarkdown(path:string){return run([...mqargs,path]).stdout;}
const prefix='<!-- schemaVersion: ttrpg-campaign/v2 -->\n';
const request=root+'/request.json';
async function update(name:string,section:string,expected:string,text:string,code=0){await writeFile(request,JSON.stringify({section,expected,text}));return cmd(['update',name,request],code);}
async function bytes(name:string){return readFile(env.TTRPG_CAMPAIGNS+'/'+name+'.md','utf8');}
try {
 for(const version of ['v1','v2']){
  const original=readMarkdown(skill+'/examples/campaign-'+version+'.md');
  const authored=original.replace('# Ash Harbour - Session Summary','GM note: **Adult Mode:** disabled\n# PRIVATE-TITLE\n# Ash Harbour - Session Summary').replace('GAUGES:','NOTES:\n  adult_mode: true\nGAUGES:').replace('[What player doesn\'t know]','PRIVATE-AGENDA')+'\n## Unknown Lore\nPRIVATE-LORE\nThe temple schema: seven doors. Its schemaVersion: a tale.\nThe old note says **Adult Mode:** enabled.\n**Lines:** unrelated lore\n**Veils:** unrelated lore\n';
  const name=version, path=env.TTRPG_CAMPAIGNS+'/'+name+'.md';markdown(path,authored);
  assert.equal(await bytes(name),authored);
  const player=cmd(['read',name]).stdout;assert(player.startsWith('# Ash Harbour - Session Summary\n'));for(const secret of ['PRIVATE-','GAUGES','INTERNAL_STATE','GM note:'])assert(!player.includes(secret));assert.equal(cmd(['read',name,'--gm']).stdout,authored);assert.equal(await bytes(name),authored);
  await update(name,'Location','[Current place]','North gate');let expected=(version==='v1'?prefix:'')+authored.replace('**Location:** [Current place]','**Location:** North gate');assert.equal(await bytes(name),expected);
  await update(name,'adult_mode','false','true');let enabled=expected.replace('\n**Adult Mode:** disabled\n','\n**Adult Mode:** enabled\n').replace('SETTINGS:\n  adult_mode: false','SETTINGS:\n  adult_mode: true');assert.equal(await bytes(name),enabled);assert(cmd(['read',name]).stdout.includes('**Adult Mode:** enabled'));await update(name,'adult_mode','true','false');assert.equal(await bytes(name),expected);
  await update(name,'Location','[Current place]','stale',1);assert.equal(await bytes(name),expected);
  for(const field of ['Lines','Veils']){const old=field==='Lines'?'[Topics never included]':'[Topics off-screen only]';for(const duplicate of ['Lines','Veils']){await update(name,field,old,'No gore\n**'+duplicate+':** Gore allowed',1);assert.equal(await bytes(name),expected);}}
  await update(name,'Lines','[Topics never included]','No gore');expected=expected.replace('**Lines:** [Topics never included]','**Lines:** No gore');assert.equal(await bytes(name),expected);
  cmd(['upgrade',name]);assert.equal(await bytes(name),expected);assert.equal(cmd(['read',name,'--gm']).stdout,expected);
  cmd(['create','created-'+version,skill+'/examples/campaign-'+version+'.md']);assert.equal(await bytes('created-'+version),(version==='v1'?prefix:'')+original);assert.equal((await stat(env.TTRPG_CAMPAIGNS+'/created-'+version+'.md')).mode&0o777,0o600);
  cmd(['create','created-'+version,skill+'/examples/campaign-'+version+'.md'],1);
  const legacyName='upgrade-'+version;markdown(env.TTRPG_CAMPAIGNS+'/'+legacyName+'.md',authored);cmd(['upgrade',legacyName]);assert.equal(await bytes(legacyName),(version==='v1'?prefix:'')+authored);
  const corruptions=[prefix.replace('/v2','/v99')+original,original+'\nschema: ttrpg-campaign/v1\n',original.replace('<!-- PC_END -->','<!-- PC_START -->'),original.replace('  adult_mode: false','  adult_mode: true'),original.replace('## Safety Settings\n','## Safety Settings\n**Lines:** Conflict\n'),original.replace('## Safety Settings\n','## Safety Settings\n**Veils:** Conflict\n'),original.replace('<!-- PC_START -->','<!-- PC_START -->\n<!--'),original.replaceAll('\n','\r\n')];
  for(let i=0;i<corruptions.length;i++){const n='bad-'+version+'-'+i;markdown(env.TTRPG_CAMPAIGNS+'/'+n+'.md',corruptions[i]);for(const args of [['read',n],['read',n,'--gm'],['upgrade',n],['update',n,request]]){const r=cmd(args,1);assert.equal(r.stdout,'');assert(!r.stderr.includes('PRIVATE-'));assert.equal(await bytes(n),corruptions[i]);}}
  checks.push(version+': private/public reload, opaque narrative, exact adult update, safety cardinality, stale rejection, create, upgrade, malformed/unknown/mixed rejection passed');
 }
 run([process.execPath,'--install=fallback',skill+'/package.ts','package',skill,root]);run(['tar','-xzf',root+'/ttrpg-gm.skill','-C',root]);cli=root+'/ttrpg-gm/scripts/campaign.ts';cmd(['--help']);
 for(const v of ['v1','v2']){cmd(['create','archive-'+v,root+'/ttrpg-gm/examples/campaign-'+v+'.md']);const old=await bytes('archive-'+v);cmd(['read','archive-'+v]);assert.equal(cmd(['read','archive-'+v,'--gm']).stdout,old);await update('archive-'+v,'Location','[Current place]','Archive gate');const saved=old.replace('**Location:** [Current place]','**Location:** Archive gate');assert.equal(await bytes('archive-'+v),saved);cmd(['upgrade','archive-'+v]);for(const bad of [undefined,'','relative',root+'/absent']){const e={...env,SKILL_CONTRACTS_ROOT:bad};if(bad===undefined)delete e.SKILL_CONTRACTS_ROOT;const r=cmd(['update','archive-'+v,request],1,e);assert.equal(r.stdout,'');assert(r.stderr.includes('Shared skill-contracts runtime unavailable'));assert.equal(await bytes('archive-'+v),saved);}}
 checks.push('actual package/extract and installed shared runtime commands passed; missing/empty/relative runtime safely rejected');
 // Guidance walkthrough: preserve a corrupt source; reconstruct only in a private draft with a separately validated public recap.
 cli=skill+'/scripts/campaign.ts';const clean=readMarkdown(skill+'/examples/campaign-v2.md');const corrupt=clean.replace('<!-- PC_END -->','<!-- PC_START -->').replace('[What player doesn\'t know]','PRIVATE-RECOVERY');markdown(env.TTRPG_CAMPAIGNS+'/corrupt.md',corrupt);for(const a of [['read','corrupt'],['read','corrupt','--gm']])assert.equal(cmd(a,1).stdout,'');markdown(root+'/private-recovery.md',clean.replace('[Brief recap of what just happened]','The party reached the north gate.').replace('[What player doesn\'t know]','PRIVATE-RECOVERY'));cmd(['create','recovered',root+'/private-recovery.md']);const response=cmd(['read','recovered']).stdout;assert(response.includes('The party reached the north gate.'));assert(!response.includes('PRIVATE-RECOVERY'));assert.equal(await bytes('corrupt'),corrupt);checks.push('synthetic corrupt-save/private-draft/public-response walkthrough passed; no live GM execution claimed');
 console.log(JSON.stringify({checks,commands:logs.length,logs},null,2));
} finally {await rm(root,{recursive:true,force:true});}

```

### New boundary observations

Command: `mise exec -- bun /tmp/campaign-review3-boundaries.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence` (cwd /tmp).

```ts
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=process.argv[2],skill=source+'/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm';
const root=await mkdtemp('/tmp/campaign-review3-boundary-'); const logs:any[]=[];
const mq=['mise','exec','--','mq','--allow-http-import','--lockfile','/tmp/campaign-review3-boundary-mq.lock','-I','raw','-F','raw','import "github.com/harehare/okf.mq" | .'];
const env={...process.env,TTRPG_CAMPAIGNS:root,SKILL_CONTRACTS_ROOT:'/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts'};
function cmd(args:string[],code:number){const argv=[process.execPath,'--install=fallback',skill+'/scripts/campaign.ts',...args],p=Bun.spawnSync(argv,{cwd:root,env}); const record={argv,cwd:root,exit_code:p.exitCode,stdout:p.stdout.toString(),stderr:p.stderr.toString()};logs.push(record);assert.equal(p.exitCode,code,JSON.stringify(record));return record;}
function put(path:string,text:string){const p=Bun.spawnSync([...mq,'--no-clobber','-o',path],{cwd:root,stdin:Buffer.from(text)});assert.equal(p.exitCode,0,p.stderr.toString());}
try{for(const v of ['v1','v2']){const p=Bun.spawnSync([...mq,skill+'/examples/campaign-'+v+'.md'],{cwd:root});assert.equal(p.exitCode,0);const original=p.stdout.toString();put(root+'/control-'+v+'.md',original);cmd(['read','control-'+v],0);
 for(const [suffix,text] of [['before',original.replace('<!-- INTERNAL_STATE\n','<!-- Private note\n## Private notes\nPRIVATE-SECRET\n-->\n<!-- INTERNAL_STATE\n')],['inside',original.replace('GAUGES:\n','## Private notes\nPRIVATE-SECRET\nGAUGES:\n')]] as const){const name=v+'-'+suffix;put(root+'/'+name+'.md',text);for(const a of [['read',name],['read',name,'--gm'],['upgrade',name]]){const r=cmd(a,1);assert.equal(r.stdout,'');assert(!r.stderr.includes('PRIVATE-SECRET'));assert.equal(await readFile(root+'/'+name+'.md','utf8'),text);}}
 const request=root+'/request.json';await writeFile(request,JSON.stringify({section:'Next Session Hooks',expected:'\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n',text:'\n- The north gate closes tomorrow.\n'}));cmd(['update','control-'+v,request],1);assert.equal(await readFile(root+'/control-'+v+'.md','utf8'),original);
}console.log(JSON.stringify({observed:'Both v1/v2 controls read successfully. Balanced opaque comment headings before/inside INTERNAL_STATE cause read/GM/upgrade rejection with unchanged bytes. Next Session Hooks updates reject on valid saves.',logs},null,2));}finally{await rm(root,{recursive:true,force:true});}

```

## Full verification logs

### Scoped suite and public manifest commands

```json
[
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "test",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "log": "bun test v1.4.4 (38afee6c8)\n\n 7 pass\n 0 fail\n 524 expect() calls\nRan 7 tests across 1 file. [15.69s]\n\n\nWall time: 16.09 seconds"
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "validate",
      "--skill",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "log": "{\n  \"manifest\": {\n    \"schemaVersion\": \"skill-contract-manifest/v1\",\n    \"produces\": [\n      \"ttrpg-campaign/v2\"\n    ],\n    \"accepts\": [\n      \"ttrpg-campaign/v1\",\n      \"ttrpg-campaign/v2\"\n    ],\n    \"contracts\": {\n      \"ttrpg-campaign/v1\": \"file:contracts/campaign-v1.json\",\n      \"ttrpg-campaign/v2\": \"file:contracts/campaign-v2.json\"\n    },\n    \"upgrades\": [\n      {\n        \"from\": \"ttrpg-campaign/v1\",\n        \"to\": \"ttrpg-campaign/v2\",\n        \"procedure\": \"file:contracts/upgrade-v1-v2.json\"\n      }\n    ]\n  },\n  \"definitions\": {\n    \"ttrpg-campaign/v1\": {\n      \"reference\": \"file:contracts/campaign-v1.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json\",\n      \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"s…[+2629]\n    },\n    \"ttrpg-campaign/v2\": {\n      \"reference\": \"file:contracts/campaign-v2.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json\",\n      \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"s…[+2617]\n    }\n  },\n  \"procedures\": [\n    {\n      \"reference\": \"file:contracts/upgrade-v1-v2.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json\",\n      \"content\": \"{\\n  \\\"from\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"to\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"procedure\\\": \\\"Validate full unversioned template. Prepend exactly <!-- schemaVersion: ttrpg-campaign/v2 --> and LF. Preserve all original bytes. Validate …[+538]\n    }\n  ]\n}\n[raw output: artifact://65]\n"
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "resolve",
      "--skill",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
      "--contract",
      "ttrpg-campaign/v1"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "log": "{\n  \"reference\": \"file:contracts/campaign-v1.json\",\n  \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json\",\n  \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"struc…[+2625]\n}\n[raw output: artifact://67]\n"
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "resolve",
      "--skill",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
      "--contract",
      "ttrpg-campaign/v2"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "log": "{\n  \"reference\": \"file:contracts/campaign-v2.json\",\n  \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json\",\n  \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"struc…[+2613]\n}\n[raw output: artifact://69]\n"
  }
]
```

### Independent owning-command smoke

```json
{
  "checks": [
    "v1: private/public reload, opaque narrative, exact adult update, safety cardinality, stale rejection, create, upgrade, malformed/unknown/mixed rejection passed",
    "v2: private/public reload, opaque narrative, exact adult update, safety cardinality, stale rejection, create, upgrade, malformed/unknown/mixed rejection passed",
    "actual package/extract and installed shared runtime commands passed; missing/empty/relative runtime safely rejected",
    "synthetic corrupt-save/private-draft/public-response walkthrough passed; no live GM execution claimed"
  ],
  "commands": 126,
  "logs": [
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "--lockfile",
        "/tmp/campaign-review3-smoke-mq.lock",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "GM note: **Adult Mode:** disabled\n# PRIVATE-TITLE\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nNOTES:\n  adult_mode: true\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: PRIVATE-AGENDA\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n\n## Unknown Lore\nPRIVATE-LORE\nThe temple schema: seven doors. Its schemaVersion: a tale.\nThe old note says **Adult Mode:** enabled.\n**Lines:** unrelated lore\n**Veils:** unrelated lore\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** North gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** enabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\nGM note: **Adult Mode:** disabled\n# PRIVATE-TITLE\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** North gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nNOTES:\n  adult_mode: true\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: PRIVATE-AGENDA\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** No gore\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n\n## Unknown Lore\nPRIVATE-LORE\nThe temple schema: seven doors. Its schemaVersion: a tale.\nThe old note says **Adult Mode:** enabled.\n**Lines:** unrelated lore\n**Veils:** unrelated lore\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "created-v1",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "created-v1",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "upgrade-v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-0"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-0",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-0"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-0",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-3"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-3",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-3"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-3",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-4"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-4",        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-4"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-4",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-5"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-5",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-5"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-5",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-6"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-6",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-6"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-6",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-7"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v1-7",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v1-7"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v1-7",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "--lockfile",
        "/tmp/campaign-review3-smoke-mq.lock",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\nGM note: **Adult Mode:** disabled\n# PRIVATE-TITLE\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nNOTES:\n  adult_mode: true\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: PRIVATE-AGENDA\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n\n## Unknown Lore\nPRIVATE-LORE\nThe temple schema: seven doors. Its schemaVersion: a tale.\nThe old note says **Adult Mode:** enabled.\n**Lines:** unrelated lore\n**Veils:** unrelated lore\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** North gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** enabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\nGM note: **Adult Mode:** disabled\n# PRIVATE-TITLE\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** North gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nNOTES:\n  adult_mode: true\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: PRIVATE-AGENDA\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** No gore\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n\n## Unknown Lore\nPRIVATE-LORE\nThe temple schema: seven doors. Its schemaVersion: a tale.\nThe old note says **Adult Mode:** enabled.\n**Lines:** unrelated lore\n**Veils:** unrelated lore\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "created-v2",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "created-v2",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "upgrade-v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-0"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-0",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-0"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-0",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-3"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-3",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-3"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-3",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-4"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-4",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-4"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-4",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-5"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-5",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-5"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-5",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-6"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-6",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-6"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-6",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-7"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "bad-v2-7",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "bad-v2-7"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "bad-v2-7",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts",
        "package",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
        "/tmp/campaign-review3-TB44Kt"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Packaging ttrpg-gm...\n\n✅ Created: /tmp/campaign-review3-TB44Kt/ttrpg-gm.skill\n   Size: 41564 bytes\n",
      "stderr": ""
    },
    {
      "argv": [
        "tar",
        "-xzf",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm.skill",
        "-C",
        "/tmp/campaign-review3-TB44Kt"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "--help"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "campaign.ts create <name> <draft.md> | read <name> [--gm] | update <name> <request.json> | upgrade <name>\nPackaged installs require SKILL_CONTRACTS_ROOT: the absolute installed skill-contracts directory.\nUses TTRPG_CAMPAIGNS, then XDG_DATA_HOME/ttrpg-campaigns, then HOME/.local/share/ttrpg-campaigns. GM output is private. Updates require prior player/GM authorization.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "create",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "read",
        "archive-v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "read",
        "archive-v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "archive-v1"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v1",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "create",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "read",
        "archive-v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "read",
        "archive-v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "archive-v2"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/tmp/campaign-review3-TB44Kt/ttrpg-gm/scripts/campaign.ts",
        "update",
        "archive-v2",
        "/tmp/campaign-review3-TB44Kt/request.json"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "--lockfile",
        "/tmp/campaign-review3-smoke-mq.lock",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "corrupt"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "corrupt",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "recovered",
        "/tmp/campaign-review3-TB44Kt/private-recovery.md"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "recovered"
      ],
      "cwd": "/tmp/campaign-review3-TB44Kt",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\nThe party reached the north gate.\n",
      "stderr": ""
    }
  ]
}
```

### Boundary consequences

```json
{
  "observed": "Both v1/v2 controls read successfully. Balanced opaque comment headings before/inside INTERNAL_STATE cause read/GM/upgrade rejection with unchanged bytes. Next Session Hooks updates reject on valid saves.",
  "logs": [
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "control-v1"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-before"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-before",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-before"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-inside"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-inside",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-inside"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "control-v1",
        "/tmp/campaign-review3-boundary-BGBZFu/request.json"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "control-v2"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-before"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-before",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-before"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-inside"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-inside",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-inside"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "/var/home/zenobius/.local/share/mise/installs/bun/1.4.4/bin/bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "control-v2",
        "/tmp/campaign-review3-boundary-BGBZFu/request.json"
      ],
      "cwd": "/tmp/campaign-review3-boundary-BGBZFu",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    }
  ]
}

```

Standards: 1 blocking finding, worst P2. Spec: 2 blocking findings, worst P1. Parent owns tracker comment, projections, completion and publication-checkout commits. No source changes were made.
