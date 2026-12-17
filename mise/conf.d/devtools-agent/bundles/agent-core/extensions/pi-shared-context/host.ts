import * as codingAgent from "@earendil-works/pi-coding-agent";
export type { Theme } from "@earendil-works/pi-coding-agent";
export interface TuiMouseEvent {
  type: "press" | "click" | "release" | "move" | "drag" | "wheel";
  button: "left" | "middle" | "right" | "none";
  x: number;
  y: number;
}
export interface TuiMouseEventResult { handled: boolean; focus?: boolean }
export interface AutocompleteItem { value: string; label: string; description?: string }

interface PiTui {
  visibleWidth(text: string): number;
  stripTerminalSequences(text: string): string;
  wrapTextWithAnsi(text: string, width: number): string[];
  truncateToWidth(text: string, width: number, ellipsis?: string, pad?: boolean): string;
  matchesKey(data: string, chord: string): boolean;
  isKeyRelease(data: string): boolean;
  Input: new () => { getValue(): string; setValue(value: string): void; handleInput(data: string): void };
}

// OMP resolves the legacy coding-agent root to its own public API.
// Its public settings singleton distinguishes it from Pi's SettingsManager.
export const isOmp = "settings" in codingAgent;
// OMP rejects legacy TUI imports; Pi does not provide the OMP UI modules.
// Load only the selected host's implementation, never both.
// A computed specifier keeps OMP's eager dependency rewriter out of Pi-only code.
const legacyTuiSpecifier = "@earendil-works/" + "pi-tui";
const legacy: PiTui | undefined = isOmp ? undefined : await import(legacyTuiSpecifier);
const width = isOmp ? await import("@oh-my-pi/pi-tui/text/width") : undefined;
const ansi = isOmp ? await import("@oh-my-pi/pi-tui/text/ansi") : undefined;
const keys = isOmp ? await import("@oh-my-pi/pi-tui/driver/input/keys") : undefined;

export const visibleWidth = width?.visibleWidth ?? legacy!.visibleWidth;
export const stripTerminalSequences = ansi?.stripEscapes ?? legacy!.stripTerminalSequences;
export const wrapTextWithAnsi = width?.wrap ?? legacy!.wrapTextWithAnsi;
export function matchesProject(query: string, text: string): boolean {
  const value = text.toLowerCase();
  let offset = 0;
  for (const character of query.toLowerCase()) {
    const found = value.indexOf(character, offset);
    if (found < 0) return false;
    offset = found + character.length;
  }
  return true;
}

export function truncateToWidth(text: string, columns: number, ellipsis = "…", pad = false): string {
  return width ? width.truncate(text, columns, ellipsis, pad) : legacy!.truncateToWidth(text, columns, ellipsis, pad);
}

export function matchesKey(data: string, chord: string): boolean {
  if (!keys) return !legacy!.isKeyRelease(data) && legacy!.matchesKey(data, chord);
  const key = keys.decodeKey(data, { kitty: true, backspaceIsCtrl: false });
  const expected = chord === "return" ? "enter" : chord;
  return key?.kind !== "release" && (key?.id === expected || (data === expected && expected.length === 1));
}

export class ProjectFilter {
  private readonly legacy = legacy ? new legacy.Input() : undefined;
  private value = "";
  private cursor = 0;
  private readonly graphemes = isOmp ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined;

  getValue(): string { return this.legacy ? this.legacy.getValue() : this.value; }
  setValue(value: string): void {
    if (this.legacy) this.legacy.setValue(value);
    else { this.value = value; this.cursor = value.length; }
  }
  handleInput(data: string): void {
    if (this.legacy) { if (!legacy!.isKeyRelease(data)) this.legacy.handleInput(data); return; }
    const key = keys!.decodeKey(data, { kitty: true, backspaceIsCtrl: false });
    if (key?.kind === "release") return;
    let before = this.cursor, after = this.cursor;
    if (key && (key.id === "left" || key.id === "ctrl+b" || key.id === "backspace" || key.id === "right" || key.id === "ctrl+f" || key.id === "delete")) {
      for (const { index, segment } of this.graphemes!.segment(this.value)) {
        if (index < this.cursor) before = index;
        if (index >= this.cursor) { after = index + segment.length; break; }
      }
    }
    switch (key?.id) {
      case "left": case "ctrl+b": this.cursor = before; return;
      case "right": case "ctrl+f": this.cursor = after; return;
      case "home": case "ctrl+a": this.cursor = 0; return;
      case "end": case "ctrl+e": this.cursor = this.value.length; return;
      case "backspace": this.value = this.value.slice(0, before) + this.value.slice(this.cursor); this.cursor = before; return;
      case "delete": this.value = this.value.slice(0, this.cursor) + this.value.slice(after); return;
      case "ctrl+u": this.value = this.value.slice(this.cursor); this.cursor = 0; return;
      case "ctrl+k": this.value = this.value.slice(0, this.cursor); return;
      case "ctrl+w": {
        const prefix = this.value.slice(0, this.cursor).replace(/\S+\s*$/, "");
        this.value = prefix + this.value.slice(this.cursor); this.cursor = prefix.length; return;
      }
    }
    const text = data.startsWith("\x1b[200~") && data.endsWith("\x1b[201~")
      ? data.slice(6, -6).replace(/[\r\n]+/g, " ")
      : key?.text;
    if (!text || /[\x00-\x1f\x7f-\x9f]/.test(text)) return;
    this.value = this.value.slice(0, this.cursor) + text + this.value.slice(this.cursor);
    this.cursor += text.length;
  }
}

export function viewport(ui: { size?: () => { columns: number; rows: number }; terminal?: { columns: number; rows: number } }): { columns: number; rows: number } {
  if (ui.size) return ui.size();
  if (ui.terminal) return ui.terminal;
  throw new Error("The interactive host does not expose its viewport.");
}

export function overlayOptions(width: string, maxHeight: string, fullscreen = false): object {
  return isOmp
    ? { overlay: true, fullscreen: true, mouse: "click" }
    : { overlay: true, overlayOptions: { anchor: "center", width, maxHeight, ...(fullscreen ? { fullscreen: true, mouseTracking: true } : {}) } };
}

export async function copyToClipboard(text: string): Promise<void> {
  const clipboard = isOmp
    ? await import("@oh-my-pi/pi-coding-agent/utils/clipboard")
    : await import("@earendil-works/pi-coding-agent");
  await clipboard.copyToClipboard(text);
}
