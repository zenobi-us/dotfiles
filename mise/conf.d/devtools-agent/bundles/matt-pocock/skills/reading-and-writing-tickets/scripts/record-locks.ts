// Cleanup must not replace persisted results or prevent release of another lock.
import { promises as fs } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import path from "node:path";

type Acquire = (file: string) => Promise<void>;
type CleanupError = { file: string; operation: "close" | "unlink"; error: string };

export async function withRecordLocks(operation: (acquire: Acquire) => Promise<Record<string, unknown>>): Promise<Record<string, unknown>> {
  const locks: { file: string; handle: FileHandle }[] = [];
  let result: Record<string, unknown> | undefined;
  let failed = false;
  let primary: unknown;
  try {
    result = await operation(async file => {
      file = path.join(await fs.realpath(path.dirname(file)), path.basename(file));
      const handle = await fs.open(file, "wx");
      locks.push({ file, handle });
    });
  } catch (error) {
    failed = true;
    primary = error;
  }
  const cleanup: CleanupError[] = [];
  for (const lock of locks.reverse()) {
    try { await lock.handle.close(); }
    catch (error) { cleanup.push({ file: lock.file, operation: "close", error: message(error) }); }
    try { await fs.unlink(lock.file); }
    catch (error) { cleanup.push({ file: lock.file, operation: "unlink", error: message(error) }); }
  }
  if (!cleanup.length) {
    if (failed) throw primary;
    return result!;
  }
  const error = failed ? message(primary) : typeof result?.error === "string" ? result.error : undefined;
  const validation = result?.validation as { details?: string[] } | undefined;
  return {
    ...(result ?? { persisted: false, changes: null }),
    ok: false,
    cleanup_errors: [...(result?.cleanup_errors as CleanupError[] | undefined ?? []), ...cleanup],
    error: [error, ...cleanup.map(item => `Lock ${item.operation} failed: ${item.error}`)].filter(Boolean).join("; "),
    validation: { status: "failed", details: [...validation?.details ?? [], "Lock cleanup failed. Saved records and primary errors remain in this result. Inspect the locks before retrying."] },
  };
}

// Ordinary idea writers take .lock first, then this shared-writer lock.
// Coverage already holds .lock and lets safeUpgrade acquire this lock once.
export async function artifactUpgradeLock(artifact: string): Promise<string> {
  return path.join(await fs.realpath(path.dirname(artifact)), `${path.basename(artifact)}.contract-upgrade.lock`);
}

function message(error: unknown): string { return error instanceof Error ? error.message : String(error); }
