// Keeps mq-db writes behind source fingerprints and compacts obsolete pages.
// The caller holds the exclusive refresh lock through indexing and queries.
import { chmod, link, open, readFile, rename, rm, stat } from "node:fs/promises";

type Run = (argv: string[]) => Promise<string>;
export type IndexSource = { database: string; paths: string[]; files: string[]; directories: string[] };
type DatabaseIdentity = { device: string; inode: string; size: number; modified: string; changed: string };
type CacheState = { version: 1; fingerprint: string; database: DatabaseIdentity; compactedSize: number };
const minimumGrowth = 64 * 1024 * 1024;

export class IndexChangedError extends Error { }

// Hard-link staging changes ctime without changing the indexed bytes.
function sameFile(left: DatabaseIdentity, right: DatabaseIdentity | undefined): boolean {
  return right !== undefined && left.device === right.device && left.inode === right.inode && left.size === right.size && left.modified === right.modified;
}

async function identity(database: string): Promise<DatabaseIdentity | undefined> {
  try {
    const value = await stat(database, { bigint: true });
    return { device: String(value.dev), inode: String(value.ino), size: Number(value.size), modified: String(value.mtimeNs), changed: String(value.ctimeNs) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return undefined;
  }
}

async function readState(path: string): Promise<CacheState | undefined> {
  let value: unknown;
  try { value = JSON.parse(await readFile(path, "utf8")); }
  catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return undefined;
  }
  if (!value || typeof value !== "object") return undefined;
  const state = value as Partial<CacheState>;
  const db = state.database;
  if (state.version !== 1 || typeof state.fingerprint !== "string" || !db ||
    typeof db.device !== "string" || typeof db.inode !== "string" || typeof db.modified !== "string" || typeof db.changed !== "string" ||
    !Number.isSafeInteger(db.size) || db.size < 0 || typeof state.compactedSize !== "number" || !Number.isSafeInteger(state.compactedSize) || state.compactedSize < 0) return undefined;
  return state as CacheState;
}

async function writeState(path: string, state: CacheState): Promise<void> {
  const temporary = `${path}.tmp`;
  const file = await open(temporary, "w", 0o600);
  try { await file.writeFile(JSON.stringify(state) + "\n"); await file.sync(); }
  finally { await file.close(); }
  await rename(temporary, path);
}

async function fingerprint(source: IndexSource, version: string): Promise<{ contents: string; revision: string }> {
  const hash = new Bun.CryptoHasher("sha256");
  const revisions = new Bun.CryptoHasher("sha256");
  hash.update(JSON.stringify(["context-index/v3", version, "--recursive", "--prune", "default-spans", "default-tokenizer"]));
  for (const path of source.directories.toSorted()) revisions.update(JSON.stringify([path, await identity(path)]));
  for (const path of source.files.toSorted()) {
    const before = await identity(path);
    if (!before) throw new IndexChangedError("Context sources changed while reading; refresh again.");
    let contents: ArrayBuffer;
    try { contents = await Bun.file(path).arrayBuffer(); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      throw new IndexChangedError("Context sources changed while reading; refresh again.");
    }
    if (JSON.stringify(before) !== JSON.stringify(await identity(path))) throw new IndexChangedError("Context sources changed while reading; refresh again.");
    hash.update(JSON.stringify([path, contents.byteLength]));
    hash.update(contents);
    revisions.update(JSON.stringify([path, before]));
  }
  return { contents: hash.digest("hex"), revision: revisions.digest("hex") };
}

async function compact(database: string, state: CacheState, run: Run): Promise<string[]> {
  const output = `${database}.compacting`;
  let warning: string | undefined;
  try {
    await rm(output, { force: true });
    await link(database, output);
    if (!sameFile(state.database, await identity(output))) throw new IndexChangedError("Context database changed before compaction; refresh again.");
    // Vacuum a private hard link. The canonical cache stays intact until
    // we publish the verified result, even if another process replaces it.
    await run(["mq-db", "vacuum", "--db", output]);
    await chmod(output, 0o600);
    const compacted = (await identity(output))!;
    await rename(output, database);
    const published = await identity(database);
    if (!sameFile(compacted, published)) throw new IndexChangedError("Context database changed during publication; refresh again.");
    state.database = published!;
    state.compactedSize = published!.size;
  } catch (error) {
    if (error instanceof IndexChangedError) throw error;
    warning = `Context cache compaction is pending: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    await Promise.all([rm(output, { force: true }), rm(`${output}.lock`, { force: true }), rm(`${output}.tmp.lock`, { force: true })]);
  }
  if (warning) {
    const current = await identity(database);
    if (!sameFile(state.database, current)) throw new IndexChangedError("Context database changed during compaction; refresh again.");
    // Creating and removing the hard link changes the original's ctime.
    // Keep the successful fingerprint without certifying an unrelated inode.
    state.database = current!;
  }
  await writeState(`${database}.state.json`, state);
  return warning ? [warning] : [];
}

/** Reconcile an index while its caller holds the exclusive refresh lock. */
export async function refreshIndex(source: IndexSource, run: Run): Promise<string[]> {
  const { database } = source;
  const statePath = `${database}.state.json`;
  const before = await identity(database);
  const previous = await readState(statePath);
  const trusted = previous && JSON.stringify(previous.database) === JSON.stringify(before);
  const version = (await run(["mq-db", "--version"])).trim();
  const current = await fingerprint(source, version);
  let state: CacheState;
  if (trusted && previous.fingerprint === current.contents) state = previous;
  else {
    // A cold build has no known inode. Publish a private build ourselves,
    // rather than certifying whichever file appears at the shared path.
    const output = before ? database : `${database}.building`;
    if (!before) await rm(output, { force: true });
    const report = await run(["mq-db", "index", ...source.paths, "--recursive", "--prune", "--output", output]);
    if (/\b[1-9][0-9]* failed\b/.test(report)) throw new Error(`Markdown indexing failed: ${report.trim()}`);
    await chmod(output, 0o600);
    const indexed = (await identity(output))!;
    if (before && (before.device !== indexed.device || before.inode !== indexed.inode)) throw new IndexChangedError("Context database changed during indexing; refresh again.");
    // Revisions detect edits that restore the same bytes, and transient
    // directory entries that mq-db's recursive discovery could have read.
    const after = await fingerprint(source, version);
    if (current.contents !== after.contents || current.revision !== after.revision) throw new IndexChangedError("Context sources changed during indexing; refresh again.");
    if (!before) {
      await rename(output, database);
      await Promise.all([rm(`${output}.lock`, { force: true }), rm(`${output}.tmp.lock`, { force: true })]);
    }
    const published = (await identity(database))!;
    if (!sameFile(indexed, published)) throw new IndexChangedError("Context database changed during publication; refresh again.");
    state = { version: 1, fingerprint: current.contents, database: published, compactedSize: trusted ? previous.compactedSize : before ? 0 : published.size };
    // Publish successful indexing before maintenance, so a failed vacuum
    // does not make the next refresh append another identical catalog.
    await writeState(statePath, state);
  }
  if (state.compactedSize === 0 || state.database.size - state.compactedSize > Math.max(minimumGrowth, state.compactedSize / 2)) return compact(database, state, run);
  return [];
}
