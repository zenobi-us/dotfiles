# Session Management Reference

## Campaign Persistence

### Save Path

```
${TTRPG_CAMPAIGNS:-${XDG_DATA_HOME:-$HOME/.local/share}/ttrpg-campaigns}/[campaign-name].md
```

Before first save, ensure the directory exists:
```bash
mkdir -p ${TTRPG_CAMPAIGNS:-${XDG_DATA_HOME:-$HOME/.local/share}/ttrpg-campaigns}
```

### Owning commands and contracts

Use `scripts/campaign.ts` from this installed skill with Bun. Run `--help` for command syntax.

1. For a new save, fill `examples/campaign-v2.md` with established state. Run `campaign.ts create <name> <draft.md>`. Creation is exclusive and uses private file permissions.
2. For a private GM reload, run `campaign.ts read <name> --gm`. Keep this output out of player chat.
3. For a player recap, run `campaign.ts read <name>`. This prints only the visible header and Current Situation outside comments. Marked blocks, unknown sections and internal state remain private.
4. After authorization, run `campaign.ts update <name> <request.json>`. The request has exactly `section`, `expected` and `text` strings. Include the exact previous content, including newlines. The command replaces only this content and preserves all other bytes.
5. For explicit conversion only, run `campaign.ts upgrade <name>`. Reads never convert. Existing files also prevent a second create.

Supported update sections are the nine START/END marker names, `INTERNAL_STATE`, `SITUATION`, `Character`, `Location`, `Session`, `Universe`, `Lines`, `Veils` and `Next Session Hooks`. Next Session Hooks selects its full body, including newlines, up to the next visible level-two heading or EOF. Retain existing opaque comments verbatim and in order in every supported body and scalar target. Change only authorized surrounding text. New, modified, removed, reordered or extra comments are rejected. New comments, headings, delimiters and identity declarations are rejected. If another section follows, a nonempty replacement must end with LF so that its heading stays on a separate line. SITUATION ends before INTERNAL_STATE. INTERNAL_STATE selects the comment body, not its delimiters. For each update, retain unknown entries inside the selected content unless their removal was authorized. Changes outside the selected content require separate authorized requests.

Use section `adult_mode` with `expected` and `text` set to `"true"` or `"false"` only after the player's explicit choice. The command changes only the visible header Adult Mode field and the INTERNAL_STATE SETTINGS adult_mode field together. Notes elsewhere remain opaque. Safety changes require explicit player authorization. Safety Settings must contain exactly one visible Lines field and one visible Veils field. Updates that introduce duplicate safety metadata fail without changing saved bytes.

Example request: `{"section":"Location","expected":"Old harbour","text":"North gate"}`.

The owner definitions are `contracts/campaign-v1.json` and `contracts/campaign-v2.json`. `contracts.json` independently declares v2 output and v1/v2 input. V1 is only the complete unversioned historical template. Explicit v1 labels are not accepted. The sole upgrade adds the v2 identity comment without changing any original bytes. The shared skill-contracts writer validates, locks and atomically saves authorized updates.

Unknown versions, mixed identities, duplicate or malformed delimiters, mismatched adult settings, unsafe encodings and stale expected content stop writes. Preserve rejected files. Historical evidence paths are read-only. Partial or ambiguous historical saves require a GM decision; do not guess a conversion. Prose references and package archives remain exempt.

Only complete visible level-two heading lines select campaign sections. Deeper headings such as `### Current Situation` and inline text such as `See ## Current Situation` remain opaque narrative, even before the real section. Headings inside comments do not select sections. Real duplicate, missing or reversed required sections remain invalid.

Existing headings in supported update bodies can remain unchanged while other body text changes. Preserve their exact heading lines, order and count. New or changed headings, comment delimiters and identity declarations remain forbidden. A field value does not start a Markdown line merely because it starts the replacement string. Identity checks use the actual saved line prefix. Thus `schema: seven doors` is narrative after `**Location:** `, but a line-start declaration or comment-opener identity remains invalid. Section selection preserves comment line breaks and offsets so it cannot expose or hide a heading during an update. Scalar selection treats each complete comment as opaque, including internal newlines. Include complete comments in the exact scalar expected and text values; retain their bytes, order and count. Genuine newlines outside comments still end the selected scalar. Player output selects the complete validated Character, Location, Session and Universe values, then removes whole comments, including their internal newlines. Visible text before and after comments remains complete. This projection does not change saved bytes or expose hidden or unknown header fields.

Character, Location, Session and Universe must each contain a visible nonblank value after removing complete comments. Whitespace-only and comment-only values are invalid in both accepted versions. Creation, update and upgrade validate complete scalar ranges before persistence. Rejected source or destination values leave the original bytes unchanged. Visible values around multiline comments remain supported.

### Campaign File Format

```markdown
<!-- schemaVersion: ttrpg-campaign/v2 -->
# [Campaign Name] - Session Summary

**Character:** [Name]
**Location:** [Current place]
**Session:** [X]
**Universe:** [Name or "Custom"]
**Adult Mode:** [enabled/disabled]

## Current Situation
[Brief recap of what just happened]

<!-- INTERNAL_STATE
GAUGES:
  stress: [0-100]
  fragmentation: [0-100]
  morality: [-100 to +100]
  desire: [0-100 or N/A]

SETTINGS:
  adult_mode: [true/false]
  last_saved: [ISO timestamp]
-->

## Player Character
<!-- PC_START -->
**Name:** [Name]
**Origin:** [Background]
**Appearance:** [Visual identity]
**Motivation:** [Drive]
**Moral Line:** [Won't cross]
**Hidden Weakness:** [Vulnerability]
<!-- PC_END -->

## World State
<!-- FACTION_START -->
- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]
<!-- FACTION_END -->

## Companions
<!-- COMPANION_START -->
- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]
  - Last interaction: [Note]
  - Hidden agenda: [What player doesn't know]
<!-- COMPANION_END -->

## NPC-NPC Relationships
<!-- NPC_NPC_START -->
- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]
<!-- NPC_NPC_END -->

## Locations Discovered
<!-- LOCATION_START -->
- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]
  - NPCs present: [Who]
  - Secrets: [Undiscovered]
<!-- LOCATION_END -->

## Active Objectives
<!-- QUEST_START -->
- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]
  - Goal: [What]
  - Stakes: [What's at risk]
  - Progress: [Current state]
<!-- QUEST_END -->

## Inventory & Resources
<!-- INVENTORY_START -->
**Currency:** [Amount]
**Key Items:** [List with significance]
**Weapons/Gear:** [Equipment and condition]
<!-- INVENTORY_END -->

## Key Decisions & Consequences
<!-- CONSEQUENCE_START -->
1. **[Decision]**
   - World: [Effect]
   - Relationships: [Effect]
   - Delayed: [What comes next]
<!-- CONSEQUENCE_END -->

## Pending Consequences
<!-- DELAYED_START -->
- **Session [X]:** [Trigger] → [Effect]
<!-- DELAYED_END -->

## Safety Settings
**Lines:** [Topics never included]
**Veils:** [Topics off-screen only]

## Next Session Hooks
- [Unresolved threat]
- [Opportunity]
- [Character thread]
- [Approaching consequence]
```

---

## Session End Protocol

### Explicit Triggers
- "Let's stop here" / "save game" / "end session"
- "I need to go" / "until next time" / "save and quit"

### Implicit Triggers (Natural Pause Points)
- After a major story beat (chapter end, boss defeat, betrayal reveal)
- After a significant choice with pending consequences
- Safe location reached, night falls, natural break

### On Session End
1. Generate Consequence Report for any unresolved choices
2. Use the owning create or authorized update command. Refresh persisted hooks with section `Next Session Hooks` and its exact prior body as `expected`. Preserve existing opaque comments, unknown fields and safety settings.
3. Provide a brief player-facing hook only if the default player projection or an independently validated public recap supports it. Keep private persisted hooks out of player chat.
4. Confirm: "Campaign saved. See you next time, [character name]."

### If Save Fails
Inform the player. Retain the private draft locally. Show only the player-safe recap in chat; never print a full save as a backup.

---

## Campaign Resume Protocol

### The "Previously On..." Summary

Reload the full save with `campaign.ts read <name> --gm` for private GM continuity only. Keep gauges, companion relationships, faction attitudes and pending consequences private. Do not derive player recap details from them.

Build the player resume only from `campaign.ts read <name>`, the owning default player projection. Use its visible title, metadata and Current Situation. Omit any detail not present there. A separately authored public recap may supply more detail only after independent validation that it contains established player-facing facts and no private state.

Use this template with the default projection alone:

```markdown
## CAMPAIGN SUMMARY: [Campaign name from the visible title]
**Session [Session]** | **[Universe]**
**Character:** [Character]
**Location:** [Location]

### Previously...
[Recap only the public Current Situation. Omit physical or mental state,
companions, faction attitudes, threats and consequences unless that public
material explicitly states them. Do not infer them from private GM state.]

Ready to continue?
```

### Summary Tone

- Keep the recap concise and cinematic without adding facts.
- Use emotional stakes or consequences only when the public material states them.
- Omit unsupported fields rather than filling them from the private reload.

### Player Options After Summary
- "Ready to continue" → resume from last scene
- "Remind me about [thing]" → provide only details present in public material
- "What were my options?" → recap only choices established in public material
- "Let's start fresh" → offer new campaign

---

## Error Recovery

### Continuity Error
```
[META PAUSE] I noticed an inconsistency: [describe conflict].
Which version is canon?
A) [First version]
B) [Second version]
C) Let's retcon — what actually happened?
```

### NPC Behavior Inconsistency
```
[META PAUSE] [NPC] acted out of character there.
A) Retcon — they actually did [consistent action]
B) In-story explanation — they were [lying/manipulated/desperate]
C) Character development — this IS who they're becoming
```

### Lost Track of State
```
[META PAUSE] Let me confirm the current situation:
- Location: [X]
- Present: [NPCs]
- Recent events: [Y]
Correct?
```

### Campaign File Corruption
```
[META PAUSE] The campaign file appears corrupted. I have preserved the original.
Validated public recap: [public recap only, or omit if none is validated]
What do you remember about: [public events that need confirmation]?
May I prepare a private recovery draft?
```

Preserve the corrupt source unchanged. Keep recovered sections and reconstruction notes in a private local draft, never in player chat. The player response may include only independently validated public recap content and questions about public events. Exclude INTERNAL_STATE, hidden character or companion details, and all unvalidated sections. If no public recap is validated, omit it and ask public questions only.

Reconstruct missing facts from confirmed player memory without exposing private material. Before recovery, obtain authorization and validate the complete private draft through the owning command. Keep the corrupt source until an authorized safe recovery; do not overwrite it with partial or unvalidated state. Resume only from validated rebuilt state.

### Dice Dispute
```
[META PAUSE] Roll breakdown:
Base: [X] + Modifier: [Y] + Situational: [Z] = Total: [Result]
Does this look right?
```

## Campaign identity boundary

Machine identity declarations begin a line with `schema:` or `schemaVersion:` (optional spaces or tabs), or begin an HTML comment with either key (optional spaces or tabs). Comment declarations with a missing colon are malformed. The only supported declaration is the exact v2 prefix at byte zero. Unknown, mixed, misplaced and malformed declarations fail without rewriting the save. Historical v1 has no declaration.

Other authored prose remains opaque. For example, `The temple schema: seven doors surround a pit.` is valid in unknown lore or authorized replacement text. Updates use the same declaration boundary and still reject delimiter injection and stale expected content.
