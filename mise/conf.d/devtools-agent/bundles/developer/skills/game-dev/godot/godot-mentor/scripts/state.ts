// Shared preference identity and validation. Readers never rewrite historical state.
import { createHash } from "node:crypto";
import { posix } from "node:path";

export const current = "godot-project-preferences/v1";
export const legacy = "godot-project-preferences-legacy/v1";
export const fields = {
  mode: ["mentor", "normal"],
  level: ["beginner", "intermediate"],
  language: ["gdscript", "csharp"],
  section_offer: ["declined"],
} as const;

export function canonicalProject(input: string): string {
  let value = input.replaceAll("\\", "/");
  if (value.includes("\0")) throw new Error("Project path must not contain NUL characters.");
  if (/^\/[a-zA-Z]\//.test(value)) value = `${value[1].toUpperCase()}:${value.slice(2)}`;
  if (/^[a-zA-Z]:\//.test(value)) {
    value = value[0].toUpperCase() + value.slice(1);
    const tail = posix.normalize(value.slice(2));
    return value.slice(0, 2) + (tail === "/" ? tail : tail.replace(/\/$/, ""));
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\0")) throw new Error("Project must be an absolute POSIX or native drive path; UNC paths are unsupported.");
  const normalized = posix.normalize(value);
  return /^\/[a-zA-Z]\//.test(normalized) ? canonicalProject(normalized) : normalized.replace(/\/$/, "") || "/";
}

export function storageKey(project: string): string {
  return createHash("sha256").update(canonicalProject(project), "utf8").digest("hex").slice(0, 16);
}

export function parse(content: string): Record<string, unknown> {
  const value = JSON.parse(content, (_key: string, value: unknown, context?: { source?: string }) => {
    // Refuse numeric spellings that JSON.stringify cannot preserve exactly.
    if (typeof value === "number" && (!Number.isFinite(value) || !context?.source || JSON.stringify(value) !== context.source)) throw new Error("Preference metadata contains a number that cannot round-trip exactly.");
    return value;
  });
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Preferences must be a JSON object.");
  return value;
}

export function identity(value: Record<string, unknown>): string {
  if (!Object.hasOwn(value, "schemaVersion")) return legacy;
  if (typeof value.schemaVersion !== "string") throw new Error("schemaVersion must be a supported contract identifier.");
  return value.schemaVersion;
}

export function validate(contract: string, content: string): boolean {
  const value = parse(content);
  if (![current, legacy].includes(contract) || identity(value) !== contract || Object.hasOwn(value, "schema")) return false;
  if (contract === legacy && Object.hasOwn(value, "schemaVersion")) return false;
  if (typeof value.project !== "string" || canonicalProject(value.project) !== value.project) return false;
  for (const [key, allowed] of Object.entries(fields)) {
    if (Object.hasOwn(value, key) && !(allowed as readonly unknown[]).includes(value[key])) return false;
  }
  return Object.keys(fields).some(key => Object.hasOwn(value, key));
}

export function checked(content: string, project: string): Record<string, unknown> {
  const value = parse(content);
  if (!validate(identity(value), content)) throw new Error("Unsupported or invalid preference contract.");
  if (value.project !== project) throw new Error("Preference project does not match the requested project; possible storage-key collision.");
  return value;
}

export function patch(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length) throw new Error("Merge requires a nonempty preference object.");
  for (const [key, item] of Object.entries(value)) {
    if (!Object.hasOwn(fields, key) || !(fields[key as keyof typeof fields] as readonly unknown[]).includes(item)) throw new Error("Merge accepts only valid mode, level, language, or section_offer values.");
  }
  return value as Record<string, unknown>;
}
