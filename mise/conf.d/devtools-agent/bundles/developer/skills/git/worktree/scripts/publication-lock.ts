// Serializes normal receipt publication and exact-plan repair within one workflow.
import { open, realpath, unlink } from "node:fs/promises";
import { join } from "node:path";

export async function acquirePublicationLock(events: string): Promise<() => Promise<void>> {
 const path = join(await realpath(events), ".publication.lock");
 let lock;
 try { lock = await open(path, "wx", 0o600); }
 catch (error) {
  if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error("Another receipt publication holds the workflow lock. Inspect its owner before removing an abandoned lock.");
  throw error;
 }
 try {
  await lock.writeFile(JSON.stringify({ pid: process.pid }));
  await lock.sync();
 } catch (error) { await lock.close(); await unlink(path); throw error; }
 return async () => { try { await lock.close(); } finally { await unlink(path); } };
}
