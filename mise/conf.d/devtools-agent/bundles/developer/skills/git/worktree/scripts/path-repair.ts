// Proves live source identity at approval, then validates retained proof without requiring live history.
import { lstat, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { DocumentReadSession } from "./document-cache";
import { validateReceipt } from "./receipt-validation";

type Fields = Record<string, unknown>;
export type SourceRecoveryProof = {
 kind: "relocated" | "recreated";
 authorization: string;
 ownership: "inactive";
 uncommitted: "retained" | "none";
};
type SourceObservation = { root: string; git_dir: string; common_dir: string; branch: string; commit: string; tree: string };
export type PathCorrection = {
 source_path: string;
 original_paths: { worktree: unknown; workspace_path: unknown };
 original_roots: { worktree: string; workspace_path: string };
 source: SourceObservation;
 parent: SourceObservation;
 launch_ref?: string;
 launch_sha256?: string;
 launch_source_path?: string;
 launch_source_root?: string;
 source_ref?: string;
 source_sha256?: string;
 recovery?: SourceRecoveryProof;
};

/** Apply rechecks live observations. Inspection uses the approved retained proof after normal cleanup. */
export async function provePathCorrection(fields: Fields, correction: PathCorrection, root: string, workflowRef: string, session: DocumentReadSession, exec: Exec, recheck = true): Promise<Fields> {
 const { source, parent } = correction;
 for (const observation of [source, parent]) {
  for (const key of ["root", "git_dir", "common_dir"] as const) if (typeof observation[key] !== "string" || !isAbsolute(observation[key])) throw new Error("Repair proof requires absolute checkout identities.");
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(observation.commit) || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(observation.tree)) throw new Error("Repair proof requires full source object IDs.");
 }
 if (source.branch !== fields.source_branch || source.common_dir !== parent.common_dir) throw new Error("Repair source does not match the recorded source branch and repository.");
 if (correction.original_paths.worktree !== fields.worktree || correction.original_paths.workspace_path !== fields.workspace_path) throw new Error("Repair original paths changed.");
 if (correction.recovery) await proveRecoveredSource(fields, correction, exec, recheck);
 let needsLaunch = false;
 for (const key of ["worktree", "workspace_path"] as const) {
  const path = fields[key];
  const actual = correction.original_roots[key];
  if (typeof path !== "string" || !isAbsolute(path) || !isAbsolute(actual)) throw new Error("Ambiguous source path: expected an absolute checkout root.");
  if (actual !== source.root && !correction.recovery) {
   if (actual !== parent.root || parent.root === source.root) throw new Error("Ambiguous source path: neither the source nor its recorded parent checkout.");
   needsLaunch = true;
  }
  const current = await optionalRealpath(path);
  if (!correction.recovery && (recheck || current !== undefined) && current !== actual) throw new Error("Repair original path identity changed.");
 }
 if (fields.worktree === correction.source_path && fields.workspace_path === correction.source_path) throw new Error("Receipt paths need no correction.");
 if (recheck) {
  if (repairFingerprint(await observeSource(correction.source_path, exec)) !== repairFingerprint(source)
   || repairFingerprint(await observeSource(String(fields.repository), exec)) !== repairFingerprint(parent)) throw new Error("Repair source evidence changed; prepare a new plan.");
  const tree = await exec("git", ["-C", source.root, "rev-parse", `${String(fields.source_commit)}^{tree}`]);
  if (tree.code || tree.stdout.trim() !== fields.source_tree) throw new Error("Recorded source object evidence is unavailable or inconsistent.");
 } else {
  // A removed source is normal historical state. An existing replacement is not the recorded checkout.
  await verifyRetainedCheckout(correction.source_path, source, exec);
  await verifyRetainedCheckout(String(fields.repository), parent, exec);
 }
 if (needsLaunch && (!correction.launch_ref || !correction.source_ref)) throw new Error("Parent-checkout mismatch requires retained launch records and source evidence; common Git identity is insufficient.");
 if (correction.launch_ref) {
  const launch = await retainedArtifact(correction.launch_ref, correction.launch_sha256, root, workflowRef, session);
  if (typeof launch.runId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(launch.runId) || (fields.run_id !== undefined && launch.runId !== fields.run_id)
   || String(launch.target) !== String(fields.pane_id) || launch.muxer !== fields.muxer || launch.agent !== fields.agent) throw new Error("Retained launch record does not bind the recorded child session.");
  if (typeof launch.cwd !== "string" || launch.cwd !== correction.launch_source_path || correction.launch_source_root !== source.root) throw new Error("Retained launch evidence identifies another source checkout.");
  const current = await optionalRealpath(launch.cwd);
  if ((recheck || current !== undefined) && current !== source.root) throw new Error("Retained launch source path identity changed.");
 }
 if (correction.source_ref) {
  const retained = await retainedArtifact(correction.source_ref, correction.source_sha256, root, workflowRef, session);
  if (!["worktree-receipt/v1", "worktree-receipt/v2"].includes(String(retained.schema)) || retained.event !== "phase-start") throw new Error("Source evidence requires a retained phase-start receipt.");
  validateReceipt(retained);
  for (const key of ["workflow_id", "ticket_ref", "repository", "source_branch", "base_branch", "attempt"]) if (retained[key] !== fields[key]) throw new Error(`Retained source receipt does not bind ${key}.`);
  if (repairFingerprint(retained.ticket) !== repairFingerprint(fields.ticket) || repairFingerprint(retained.workflow) !== repairFingerprint(fields.workflow)) throw new Error("Retained source receipt has another ticket or workflow.");
  const startPhase = fields.phase === "implementation" ? "start" : fields.phase;
  if (retained.phase !== startPhase || (retained.receipt_id !== fields.receipt_id && retained.receipt_id !== fields.parent_receipt)) throw new Error("Retained source receipt does not bind the target phase.");
  const changedSource = retained.source_commit !== fields.source_commit || retained.source_tree !== fields.source_tree;
  if (changedSource && !["implementation", "fix"].includes(String(fields.phase))) throw new Error("Retained source receipt does not bind the frozen source.");
  if (recheck && changedSource) {
   const tree = await git(source.root, ["rev-parse", `${String(retained.source_commit)}^{tree}`], exec);
   const ancestry = await exec("git", ["-C", source.root, "merge-base", "--is-ancestor", String(retained.source_commit), String(fields.source_commit)]);
   if (tree !== retained.source_tree || ancestry.code) throw new Error("Retained source receipt is not an ancestor of the recorded implementation.");
  }
  for (const key of ["worktree", "workspace_path"] as const) {
   if (retained[key] !== correction.launch_source_path) throw new Error("Retained source receipt identifies another source checkout.");
  }
 }
 return { ...fields, worktree: correction.source_path, workspace_path: correction.source_path };
}

async function proveRecoveredSource(fields: Fields, correction: PathCorrection, exec: Exec, recheck: boolean): Promise<void> {
 const proof = correction.recovery!;
 if (!["relocated", "recreated"].includes(proof.kind) || typeof proof.authorization !== "string" || !proof.authorization.trim()
  || proof.ownership !== "inactive" || !["retained", "none"].includes(proof.uncommitted)
  || (proof.kind === "recreated" && proof.uncommitted !== "none")) throw new Error("Recovery requires approved inactive ownership and retained source; lost or unknown uncommitted work cannot be recovered.");
 for (const key of ["worktree", "workspace_path"] as const) {
  const path = fields[key];
  if (typeof path !== "string" || !isAbsolute(path) || correction.original_roots[key] !== path) throw new Error("Recovery original paths must identify the missing checkout.");
  if (!recheck) continue;
  try {
   await lstat(path);
  } catch (error) {
   if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
   throw error;
  }
  throw new Error("Recovery original paths must remain absent.");
 }
 if (!recheck) return;
 const inventory = await exec("wt", ["-C", correction.parent.root, "--config-set", "list.full=false", "--config-set", "list.summary=false", "list", "--format=json", "--branches"]);
 if (inventory.code) throw new Error("Worktrunk source inventory is unavailable.");
 const output = JSON.parse(inventory.stdout);
 const rows = Array.isArray(output) ? output : output.schema === 2 ? output.items : undefined;
 if (!Array.isArray(rows)) throw new Error("Worktrunk returned an unsupported inventory schema.");
 const candidates = new Set<string>();
 for (const row of rows) {
  const path = row.path ?? row.worktree?.path;
  if (row.branch !== fields.source_branch || typeof path !== "string") continue;
  const actual = await optionalRealpath(path);
  if (actual) candidates.add(actual);
 }
 if (candidates.size !== 1 || !candidates.has(correction.source.root)) throw new Error("Worktrunk source candidates are missing or ambiguous.");
 const ancestry = await exec("git", ["-C", correction.source.root, "merge-base", "--is-ancestor", String(fields.source_commit), correction.source.commit]);
 if (ancestry.code) throw new Error("Recovered source does not retain the recorded commit.");
 if (proof.kind === "recreated") {
  const status = await exec("git", ["--no-optional-locks", "-C", correction.source.root, "status", "--porcelain=v1", "--untracked-files=all"]);
  if (status.code || status.stdout.trim()) throw new Error("Recreated committed source must be clean and readable.");
 }
}

async function retainedArtifact(ref: string, digest: string | undefined, root: string, workflowRef: string, session: DocumentReadSession): Promise<Fields> {
 if (!ref.startsWith(`${workflowRef}/artifacts/`) || ref.split("/").includes("..")) throw new Error("Repair evidence must be a retained artifact in this workflow.");
 const path = join(root, ref);
 const document = await session.read(path, root);
 if (session.digest(path) !== digest) throw new Error("Repair evidence checksum changed.");
 return document.fields;
}

export async function observeSource(path: string, exec: Exec): Promise<SourceObservation> {
 const identity = await checkoutIdentity(path, exec);
 return { ...identity, branch: await git(path, ["symbolic-ref", "--short", "HEAD"], exec), commit: await git(path, ["rev-parse", "HEAD"], exec), tree: await git(path, ["rev-parse", "HEAD^{tree}"], exec) };
}

/** YAML and JSON readers may reorder keys; approval must bind values, not map order. */
export function repairFingerprint(value: unknown): string {
 const canonical = JSON.stringify(value, (_key, item: unknown) => {
  if (!item || typeof item !== "object" || Array.isArray(item)) return item;
  return Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)));
 });
 return createHash("sha256").update(canonical).digest("hex");
}

async function verifyRetainedCheckout(path: string, observation: SourceObservation, exec: Exec): Promise<void> {
 if (await optionalRealpath(path) === undefined) return;
 const current = await checkoutIdentity(path, exec);
 for (const key of ["root", "git_dir", "common_dir"] as const) if (current[key] !== observation[key]) throw new Error("Repair checkout identity changed.");
}

async function checkoutIdentity(path: string, exec: Exec): Promise<Pick<SourceObservation, "root" | "git_dir" | "common_dir">> {
 if (!isAbsolute(path)) throw new Error("Source evidence requires an absolute checkout root.");
 const root = await realpath(await git(path, ["rev-parse", "--show-toplevel"], exec));
 if (await realpath(path) !== root) throw new Error("Source evidence must identify the checkout root, not a subdirectory.");
 return { root, git_dir: await realpath(await git(path, ["rev-parse", "--absolute-git-dir"], exec)), common_dir: await realpath(await git(path, ["rev-parse", "--path-format=absolute", "--git-common-dir"], exec)) };
}

async function git(path: string, args: string[], exec: Exec): Promise<string> {
 const result = await exec("git", ["-C", path, ...args]);
 if (result.code || !result.stdout.trim()) throw new Error("Source Git evidence is unavailable.");
 return result.stdout.trim();
}

async function optionalRealpath(path: string): Promise<string | undefined> {
 try { return await realpath(path); }
 catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
}
