// Campaign Markdown stays opaque except for owner delimiters. Splicing preserves unknown content.
import type { UpgradeOwner } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

export const current = "ttrpg-campaign/v2";
export const legacy = "ttrpg-campaign/v1";
const identity = `<!-- schemaVersion: ${current} -->\n`;
// Fields begin a line or an HTML comment; narrative substrings are not declarations.
const identityField = /(?:^[ \t]*(?:schemaVersion|schema)[ \t]*:|<!--[ \t]*(?:schemaVersion|schema)\b)/gm;
export const blocks = ["PC", "FACTION", "COMPANION", "NPC_NPC", "LOCATION", "QUEST", "INVENTORY", "CONSEQUENCE", "DELAYED"];
const headings = ["Current Situation", "Player Character", "World State", "Companions", "NPC-NPC Relationships", "Locations Discovered", "Active Objectives", "Inventory & Resources", "Key Decisions & Consequences", "Pending Consequences", "Safety Settings", "Next Session Hooks"];

/** Return the validated contract identity without rewriting content. Throw for unsupported or unsafe saves. */
export function readCampaign(content: string): string {
  const contract = owner.identify(content) ?? legacy;
  if (![current, legacy].includes(contract) || !owner.validate(contract, content)) throw new Error("Unsupported or unsafe campaign structure; preserve the original file.");
  return contract;
}

/** Return only the public title, metadata and uncommented situation. Throw if the full private save is invalid. */
export function playerView(content: string): string {
  readCampaign(content);
  // Entire marked blocks can contain secrets outside comments. Never print them in player output.
  const situation = sectionRange(content, "Current Situation");
  const visibleHeader = publicHeader(content);
  const header = visibleHeader.match(/^# .+ - Session Summary$/m)![0];
  const fields = ["Character", "Location", "Session", "Universe", "Adult Mode"].map(name => {
    // The structural mask retains comment LFs; use complete scalar ranges before removing comments.
    const range = headerFieldRange(content, name);
    return `**${name}:** ` + content.slice(range.start, range.end).replace(/<!--[\s\S]*?-->/g, "");
  });
  return [header, ...fields, "", "## Current Situation", content.slice(situation.start, situation.end).replace(/<!--[\s\S]*?-->/g, "").trim(), ""].join("\n");
}

const owner = {
  identify(content: string): string | null {
    const declarations = [...content.matchAll(identityField)];
    if (declarations.length === 0) return null;
    if (declarations.length !== 1 || !content.startsWith(identity)) throw new Error("Unknown, mixed or misplaced campaign identity.");
    return current;
  },
  detectLegacy(content: string): string[] { return owner.identify(content) === null && owner.validate(legacy, content) ? [legacy] : []; },
  validate(contract: string, content: string): boolean {
    try {
      if (contract !== current && contract !== legacy) return false;
      if (owner.identify(content) !== (contract === current ? current : null)) return false;
      if (content.includes("\r") || content.includes("\0") || !/^# .+ - Session Summary\n/m.test(content)) return false;
      const comments = [...content.matchAll(/<!--[\s\S]*?-->/g)];
      if (content.split("<!--").length - 1 !== comments.length || content.split("-->").length - 1 !== comments.length || comments.some(m => m[0].slice(4, -3).includes("<!--"))) return false;
      const visibleHeader = publicHeader(content);
      if ([...visibleHeader.matchAll(/^# .+ - Session Summary$/gm)].length !== 1) return false;
      for (const name of ["Character", "Location", "Session", "Universe"]) {
        headerFieldRange(content, name);
      }
      const adultRange = headerFieldRange(content, "Adult Mode");
      const adultValue = content.slice(adultRange.start, adultRange.end);
      if (!["enabled", "disabled"].includes(adultValue)) return false;
      let last = -1;
      for (const heading of headings) {
        const range = sectionRange(content, heading);
        if (range.start <= last) return false;
        last = range.start;
      }
      const state = comments.filter(m => m[0].startsWith("<!-- INTERNAL_STATE\n"));
      if (state.length !== 1) return false;
      const situation = sectionRange(content, "Current Situation");
      if (state[0].index! < situation.start || state[0].index! + state[0][0].length > situation.end) return false;
      if (!/^GAUGES:$/m.test(state[0][0])) return false;
      const setting = adultSettingRange(content);
      if (content.slice(setting.start, setting.end) !== (adultValue === "enabled" ? "true" : "false")) return false;
      for (let i = 0; i < blocks.length; i++) {
        const range = blockRange(content, blocks[i]);
        const section = sectionRange(content, headings[i + 1]);
        if (range.start < section.start || range.end > section.end) return false;
      }
      for (const name of ["Lines", "Veils"]) safetyFieldRange(content, name);
      return true;
    } catch { return false; }
  },
  preservation(_contract: string, content: string): string { return content.startsWith(identity) ? content.slice(identity.length) : content; },
  mutable(path: string): boolean { return path.endsWith(".md") && !path.split("/").some(part => ["events", "artifacts", "snapshots", "history"].includes(part)); },
  destinations(operation: string): string[] {
    if (!["update", "upgrade"].includes(operation)) throw new Error("Use update or explicit upgrade.");
    return [current];
  },
  convert(procedure: string, from: string, to: string, content: string) {
    if (procedure !== "file:contracts/upgrade-v1-v2.json" || from !== legacy || to !== current || !owner.validate(legacy, content)) throw new Error("No safe campaign conversion.");
    return { content: identity + content, lossless: true, requiresDecision: false };
  },
  mutate(operation: string, _contract: string, content: string, request: unknown): string {
    if (operation !== "update" || !request || typeof request !== "object" || Array.isArray(request)) throw new Error("Expected an authorized campaign update request.");
    const data = request as Record<string, unknown>;
    if (Object.keys(data).sort().join(",") !== "expected,section,text" || typeof data.section !== "string" || typeof data.expected !== "string" || typeof data.text !== "string") throw new Error("Update requires section, expected and text strings only.");
    if (data.section === "adult_mode") {
      if (!["true", "false"].includes(data.expected) || !["true", "false"].includes(data.text)) throw new Error("Adult mode requires explicit boolean strings.");
      const before = data.expected === "true" ? "enabled" : "disabled";
      const after = data.text === "true" ? "enabled" : "disabled";
      const visible = headerFieldRange(content, "Adult Mode");
      const setting = adultSettingRange(content);
      if (content.slice(visible.start, visible.end) !== before || content.slice(setting.start, setting.end) !== data.expected) throw new Error("Adult mode changed; reload before saving.");
      // Replace from the later range so the original offsets remain valid.
      const updated = content.slice(0, setting.start) + data.text + content.slice(setting.end);
      return updated.slice(0, visible.start) + after + updated.slice(visible.end);
    }
    if (![...blocks, "INTERNAL_STATE", "SITUATION", "Character", "Location", "Session", "Universe", "Lines", "Veils", "Next Session Hooks"].includes(data.section)) throw new Error("Unknown campaign update section.");
    const range = updateRange(content, data.section);
    if (content.slice(range.start, range.end) !== data.expected) throw new Error("Campaign block changed; reload before saving.");
    if (data.section === "Next Session Hooks" && range.end < content.length && data.text !== "" && !data.text.endsWith("\n")) throw new Error("Preserve the following section's line boundary.");
    // All selected ranges retain opaque comments verbatim and in order, not just hooks.
    const comments = data.expected.match(/<!--[\s\S]*?-->/g) ?? [];
    let index = 0;
    const replacement = data.text.replace(/<!--[\s\S]*?-->/g, comment => {
      if (comment !== comments[index++]) throw new Error("Preserve existing campaign comments.");
      return comment.replace(/[^\n]/g, " ");
    });
    if (index !== comments.length) throw new Error("Preserve existing campaign comments.");
    const previous = visibleContent(data.expected);
    // Use the saved prefix: inline scalar prose does not start a declaration line.
    const linePrefix = content.slice(content.lastIndexOf("\n", range.start - 1) + 1, range.start);
    // Existing body headings are opaque, but their text, order and count cannot change.
    const previousHeadings = (linePrefix + previous).match(/^#{1,6} [^\n]*/gm) ?? [];
    const replacementHeadings = (linePrefix + replacement).match(/^#{1,6} [^\n]*/gm) ?? [];
    if (replacement.includes("<!--") || replacement.includes("-->") || (linePrefix + data.text).search(identityField) !== -1
      || previousHeadings.length !== replacementHeadings.length
      || previousHeadings.some((heading, index) => heading !== replacementHeadings[index])) throw new Error("Replacement cannot introduce delimiters or contract identity.");
    return content.slice(0, range.start) + data.text + content.slice(range.end);
  },
} satisfies UpgradeOwner;
export default owner;
function sectionRange(content: string, heading: string): { start: number; end: number } {
  const marker = `## ${heading}\n`;
  const visible = visibleContent(content);
  const matches = [...visible.matchAll(new RegExp(`^${marker}`, "gm"))];
  if (matches.length !== 1) throw new Error("Missing or duplicate campaign section.");
  const start = matches[0].index!;
  const next = visible.indexOf("\n## ", start + marker.length - 1);
  return { start: start + marker.length, end: next < 0 ? content.length : next + 1 };
}

function blockRange(content: string, name: string): { start: number; end: number } {
  const open = `<!-- ${name}_START -->`;
  const close = `<!-- ${name}_END -->`;
  const start = content.indexOf(open);
  const end = content.indexOf(close);
  if (start < 0 || end < start + open.length || content.indexOf(open, start + 1) !== -1 || content.indexOf(close, end + 1) !== -1) throw new Error("Missing, duplicate or reversed campaign delimiters.");
  return { start: start + open.length, end };
}

function updateRange(content: string, section: string): { start: number; end: number } {
  if (blocks.includes(section)) return blockRange(content, section);
  if (section === "Next Session Hooks") return sectionRange(content, section);
  const stateStart = content.indexOf("<!-- INTERNAL_STATE\n");
  if (section === "INTERNAL_STATE") return { start: stateStart + "<!-- INTERNAL_STATE\n".length, end: content.indexOf("-->", stateStart) };
  if (section === "SITUATION") return { start: sectionRange(content, "Current Situation").start, end: stateStart };
  return ["Lines", "Veils"].includes(section) ? safetyFieldRange(content, section) : headerFieldRange(content, section);
}

function fieldRange(content: string, prefix: string, bounds: { start: number; end: number }): { start: number; end: number } {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...content.slice(bounds.start, bounds.end).matchAll(new RegExp(`^${escaped}([^\\n]*)$`, "gm"))];
  if (matches.length !== 1 || !matches[0][1].trim()) throw new Error("Missing or duplicate campaign field.");
  const start = bounds.start + matches[0].index! + prefix.length;
  return { start, end: start + matches[0][1].length };
}

function headerFieldRange(content: string, name: string): { start: number; end: number } {
  const visible = visibleContent(content, false);
  return fieldRange(visible, `**${name}:** `, { start: 0, end: publicHeader(content).length });
}

function safetyFieldRange(content: string, name: string): { start: number; end: number } {
  return fieldRange(visibleContent(content, false), `**${name}:** `, sectionRange(content, "Safety Settings"));
}

function adultSettingRange(content: string): { start: number; end: number } {
  const start = content.indexOf("<!-- INTERNAL_STATE\n") + "<!-- INTERNAL_STATE\n".length;
  const end = content.indexOf("-->", start);
  const state = content.slice(start, end);
  const settings = [...state.matchAll(/^SETTINGS:\n/gm)];
  if (settings.length !== 1) throw new Error("Missing or duplicate campaign settings.");
  const settingsStart = start + settings[0].index! + settings[0][0].length;
  const next = content.slice(settingsStart, end).search(/^\S/gm);
  return fieldRange(content, "  adult_mode: ", { start: settingsStart, end: next < 0 ? end : settingsStart + next });
}

function visibleContent(content: string, preserveLineBreaks = true): string {
  // Scalar ranges must cross comment-internal LFs, but section boundaries retain line positions.
  return content.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(preserveLineBreaks ? /[^\n]/g : /[\s\S]/g, " "));
}

function publicHeader(content: string): string {
  const visible = visibleContent(content);
  const boundary = sectionRange(content, "Current Situation").start - "## Current Situation\n".length;
  return visible.slice(0, boundary);
}
