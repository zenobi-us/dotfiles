// Publish complete fixture output before its final path becomes visible.
import { randomUUID } from "node:crypto";
import { renameSync, writeFileSync } from "node:fs";

export function publishFixture(path: string, content: string): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, content, { flag: "wx" });
  renameSync(temporary, path);
}
