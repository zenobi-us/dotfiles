import { expect, test } from "bun:test";
import { hasTerminalConfirmation } from "../drivers/tui-confirmation.ts";

test.each([
  "? Help",
  "? Inspect",
  "Esc/? Back",
  "Up/Down PgUp/PgDn Home/End | Esc/? Back | 1-18/84",
  "Enter Open | ? Help | Esc Back",
  "[?] Help - learn the keys and the road",
  "? Help | [?] Back",
  "? opens this help. Esc or ? returns without an action.",
  "Help pauses play. Esc or ? returns without an action.",
  "Esc or ? returns",
  "THE HOLLOW ROAD [?] Help",
  "Character creation    [?] Help",
])("native question-key legend is not a confirmation: %s", line => {
  expect(hasTerminalConfirmation(line)).toBe(false);
});

test.each([
  "Delete files? [y/N]",
  "Delete files [y/N]",
  "[yes/no]",
  "(n/y)",
  "Delete files?",
  "Delete files ?",
  "Delete files? Press Enter",
  "Are you sure?",
  "Confirm operation",
  "Proceed",
  "Continue",
  "[C] Continue",
  "Continue selects the newest save.",
  "?",
  "Esc/?",
  "Esc/? Back | Delete files?",
  "? Help | Continue",
  "? Help | Delete files? [y/N]",
  "? Delete files? [y/N]",
  "[?] Help | Delete files? [y/N]",
  "THE HOLLOW ROAD [?] Help | Delete files? [y/N]",
  "THE HOLLOW ROAD [?] Help | Delete files?",
  "THE HOLLOW ROAD [?] Help | Confirm name",
  "THE HOLLOW ROAD [?] Help | Continue",
  "THE HOLLOW ROAD [?] Delete files",
  "Need [?] Help?",
])("native real or ambiguous confirmation remains gated: %s", line => {
  expect(hasTerminalConfirmation(line)).toBe(true);
});
