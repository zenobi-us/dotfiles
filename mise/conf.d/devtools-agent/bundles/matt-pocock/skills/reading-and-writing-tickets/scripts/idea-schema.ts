import Ajv from "ajv@^8.17.1";
import schema from "../references/contracts/idea-v1.json";
import { correctionHistory } from "./corrections.ts";

const ajv = new Ajv({ allErrors: true, ownProperties: true });
const validator = ajv.compile(schema);

export function validateIdea(fields: Record<string, unknown>, expectedId?: string): string[] {
  if (!validator(fields)) return [ajv.errorsText(validator.errors)];
  const errors: string[] = [];
  try { correctionHistory(fields.corrections); }
  catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
  if (expectedId !== undefined && fields.id !== expectedId) errors.push("id must match the idea filename.");
  const concepts = fields.concepts as { id: string; text: string }[];
  if (new Set(concepts.map(concept => concept.id)).size !== concepts.length) errors.push("Concept identities must be unique.");
  if ((fields.expansion as string).trim().split(/\r?\n\s*\r?\n/).length > 2) errors.push("Expansion must contain one or two paragraphs.");
  for (const relationship of fields.relationships as { ref?: string }[]) {
    if (relationship.ref !== undefined && !safeReference(relationship.ref)) errors.push("Relationship reference must be a safe canonical path, shared reference, or HTTPS URL.");
  }
  for (const concept of concepts) {
    for (const field of ["work_status", "claim", "receipt"]) {
      if (Object.hasOwn(concept, field)) errors.push(`Concepts must not contain ${field}; capture does not establish execution or coverage.`);
    }
  }
  return errors;
}

function safeReference(ref: string): boolean {
  if (/^https:\/\//.test(ref)) {
    try { const url = new URL(ref); return !url.username && !url.password; } catch { return false; }
  }
  const relative = ref.startsWith("shared://") ? ref.slice(9) : ref;
  return !relative.includes("\\") && !relative.includes("\0") && !relative.includes("%") && !relative.includes(":")
    && relative.split("/").every(part => Boolean(part) && part !== "." && part !== "..");
}
