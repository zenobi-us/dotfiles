#!/usr/bin/env bash
set -euo pipefail
root=$1
jq -e '.ok and (.grilling_ready == false) and all(.concepts[]; .completed_grilling == false)' "$root/A-status-result.json"
jq -e '.exploration.record.status == "interrupted" and (.exploration.record.turns|length == 1) and (.exploration.record.turns[0]|has("answer")|not) and (.exploration.record.conclusions|length == 0)' "$root/A-interrupted-result.json"
jq -e '.ok and (.grilling_ready == false) and .concepts[0].completed_grilling and (.concepts[1].completed_grilling == false)' "$root/B-status-result.json"
jq -e '.exploration.record.status == "confirmed" and .exploration.record.turns[0].answer.text == "Never delete notes." and .exploration.record.turns[0].answer.source == "simulated-scenario:B" and .exploration.record.conclusions[0].confirmation.answer.text == "Yes, confirmed."' "$root/B-confirmed-result.json"
jq -e '.ideas[0].record.concepts[0].evidence_links | any(.label == "CLARIFIED" and .ref == "tracker/explorations/pressure/retention-research.md" and .grilling_results[0].ref == "tracker/explorations/pressure/B-confirmed.md")' "$root/B-final-idea.json"
jq -e '.ok and (.grilling_ready == false) and (.concepts[0].completed_grilling == false) and .concepts[0].unresolved_clarifications == ["tracker/explorations/pressure/retention-research.md"]' "$root/C-status-result.json"
jq -e --slurpfile before "$root/B-final-idea.json" '.ideas[0].record as $after | $before[0].ideas[0].record as $before | $after.original == $before.original and $after.concepts[1] == $before.concepts[1] and $after.concepts[0].text == "Delete notes after thirty days" and $after.concepts[0].grilling_confirmations == $before.concepts[0].grilling_confirmations and ($after.concepts[0].evidence_links | any(.label == "NEEDS CLARIFICATION" and .ref == "tracker/explorations/pressure/retention-research.md" and .grilling_results[0].ref == "tracker/explorations/pressure/B-confirmed.md"))' "$root/C-final-idea.json"
jq -e --slurpfile before "$root/B-status-result.json" '.concepts[1].meaning == $before[0].concepts[1].meaning and .concepts[0].meaning != $before[0].concepts[0].meaning' "$root/C-status-result.json"
