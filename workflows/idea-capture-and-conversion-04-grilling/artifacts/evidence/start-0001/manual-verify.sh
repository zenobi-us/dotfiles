#!/usr/bin/env bash
set -euo pipefail
set -x
records=$1
repository=$2
scratch=$3
"$records" exploration status --repository "$repository" --request "$scratch/manual-status.json" > "$scratch/manual-reopened-status.json"
"$records" read --repository "$repository" --idea manual-notes > "$scratch/manual-reopened-idea.json"
for id in retention-research retention-confirmed-4 reopening-confirmed-4; do
  jq -n --arg id "$id" '{idea_ref:"tracker/ideas/manual-notes.md",id:$id}' > "$scratch/manual-read-$id.json"
  "$records" exploration read --repository "$repository" --request "$scratch/manual-read-$id.json" > "$scratch/manual-read-$id-result.json"
done
jq -e '.ok and .grilling_ready and (.concepts|length == 2) and all(.concepts[]; .completed_grilling)' "$scratch/manual-reopened-status.json"
jq -e '.grilling_ready == false and .concepts[0].completed_grilling and (.concepts[1].completed_grilling == false)' "$scratch/manual-stage-one-status-result.json"
jq -e --slurpfile previous "$scratch/manual-stage-one-idea-result.json" '.ideas[0].record as $record | $record.original == "Keep temporary interview notes and reopen them in a later session." and $record.status == "open" and $record.suggestions == [] and ($record.concepts[0] == $previous[0].ideas[0].record.concepts[0]) and $record.concepts[0].evidence_links[0].label == "CLARIFIED" and $record.concepts[0].evidence_links[0].ref == "tracker/explorations/manual-notes/retention-research.md" and $record.concepts[0].evidence_links[0].grilling_results[0].ref == "tracker/explorations/manual-notes/retention-confirmed-4.md"' "$scratch/manual-reopened-idea.json"
jq -e --slurpfile saved "$scratch/manual-research-result.json" '.exploration.sha256 == $saved[0].exploration.sha256' "$scratch/manual-read-retention-research-result.json"
jq -e '.exploration.record.status == "confirmed" and .exploration.record.turns[0].answer.text == "never delete notes." and .exploration.record.conclusions[0].confirmation.answer.text == "yes"' "$scratch/manual-read-retention-confirmed-4-result.json"
jq -e '.exploration.record.status == "confirmed" and .exploration.record.turns[0].answer.text == "agree" and .exploration.record.conclusions[0].confirmation.answer.text == "yes"' "$scratch/manual-read-reopening-confirmed-4-result.json"
test ! -e "$repository/tracker/tickets"
test ! -e "$repository/tracker/initiatives"
