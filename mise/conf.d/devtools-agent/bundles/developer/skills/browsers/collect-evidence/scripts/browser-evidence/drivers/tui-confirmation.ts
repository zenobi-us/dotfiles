const confirmation = /[\[(]\s*(?:y(?:es)?\s*[/|,]\s*n(?:o)?|n(?:o)?\s*[/|,]\s*y(?:es)?)\s*[\])]|\b(?:confirm|are you sure|proceed|continue)\b/i;
const questionShortcut = /(^|\|)\s*(?:(?:[A-Za-z][A-Za-z0-9+-]*\/)*\?|\[\?\])(?=\s+\S)|\b(?:Esc(?:ape)?|Enter|Return|Tab|Space|Backspace|Delete|Insert|Home|End|PgUp|PgDn|PageUp|PageDown|F\d{1,2})(?:\/|\s+or\s+)\?(?=\s+\S)/g;

const inlineHelpShortcut = /(^|\s)\[\?\](?=\s+Help\b)/g;

export function hasTerminalConfirmation(line: string): boolean {
  if (confirmation.test(line)) return true;
  return line.includes("?") && line.replace(questionShortcut, "$1").replace(inlineHelpShortcut, "$1").includes("?");
}
