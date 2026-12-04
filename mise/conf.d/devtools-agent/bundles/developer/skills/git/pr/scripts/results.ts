// Validates owned results, not native GitHub payloads. Readers never rewrite input.
import Ajv from "ajv@^8.17.1";
import definitions from "../references/contracts/results.schema.json";
import type { Meta } from "./commands/meta.ts";
import type { Verdict } from "./commands/branch.ts";
import type { ReviewState } from "./commands/threads.ts";

export const RESULT = {
  metadata: "pr-metadata/v1",
  branch: "branch-verdict/v1",
  reviews: "pr-review-state/v1",
  watch: "pr-watch-event/v1",
  reply: "pr-thread-reply/v1",
  resolution: "pr-thread-resolution/v1",
  comment: "pr-line-comment/v1",
} as const;

type Contract = typeof RESULT[keyof typeof RESULT];
const ajv = new Ajv({ allErrors: true, ownProperties: true });
ajv.addSchema(definitions, "pr-results");
const validators = new Map(Object.values(RESULT).map(id => [id, ajv.compile({ $ref: `pr-results#/definitions/${id.split("/")[0]}` })]));

/** Check identity before interpretation. Unknown extension fields remain untouched. */
export function assertResult<C extends Contract>(value: unknown, contract: C): asserts value is (
  C extends typeof RESULT.metadata ? Meta : C extends typeof RESULT.reviews ? ReviewState : Record<string, unknown>
) {
  const validate = validators.get(contract)!;
  if (!validate(value)) throw new Error(`Invalid ${contract}: ${ajv.errorsText(validate.errors)}`);
  // The authoritative schema has checked each selected shape before these semantic checks.
  if (contract === RESULT.metadata) {
    const record = value as Meta;
    if (record.changedFilesCount !== record.changedFiles.length
      || record.hasExistingPr !== (record.prNumber !== null)
      || (record.hasExistingPr ? record.prTitle === null || record.prUrl === null : record.prTitle !== null || record.prUrl !== null)) {
      throw new Error("Inconsistent PR metadata.");
    }
  }
  if (contract === RESULT.branch) {
    const record = value as Verdict;
    if (record.valid !== (record.errors.length === 0)) throw new Error("Inconsistent branch verdict.");
  }
  if (contract === RESULT.reviews) {
    const record = value as ReviewState;
    if (record.total !== record.threads.length || record.unresolved !== record.threads.filter(thread => !thread.isResolved).length) {
      throw new Error("Inconsistent review counts.");
    }
  }
  if (contract === RESULT.watch) {
    const record = value as { threads: { unresolved: number; items: unknown[] }; checks: { total: number; passed: number; pending: unknown[]; failed: unknown[] } };
    if (record.threads.unresolved !== record.threads.items.length
      || record.checks.total < record.checks.passed + record.checks.pending.length + record.checks.failed.length) {
      throw new Error("Inconsistent watch counts.");
    }
  }
}
