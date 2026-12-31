// One validator accepts historical exact-byte proof and current requirement-content proof.
import Ajv from "ajv@^8.17.1";
import historical from "../references/contracts/coverage-v1.json";
import contentProof from "../references/contracts/coverage-v2.json";
import current from "../references/contracts/coverage-v3.json";

export type Proof = { kind: "initiative" | "ticket"; id: string; ref: string; sha256: string; content_sha256?: string };
export type Mapping = { concept_id: string; meaning: string; destinations: Proof[]; explanation: string };
export type Proposal = { id: string; mappings: Mapping[]; question?: string; confirmation?: { approved: true; question: string; answer: { text: string; source: string } } };
export type Coverage = { schemaVersion: "tracker-coverage/v1" | "tracker-coverage/v2" | "tracker-coverage/v3"; proposals: Proposal[] };
const ajv = new Ajv({ allErrors: true, ownProperties: true });
const validators = { "tracker-coverage/v1": ajv.compile(historical), "tracker-coverage/v2": ajv.compile(contentProof), "tracker-coverage/v3": ajv.compile(current) };
export function validCoverage(value: unknown): value is Coverage {
  if (!value || typeof value !== "object" || !("schemaVersion" in value) || !Object.hasOwn(validators, String(value.schemaVersion))) return false;
  return !!validators[value.schemaVersion as keyof typeof validators](value);
}
