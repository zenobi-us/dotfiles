import { spyOn } from "bun:test";
import * as childProcess from "node:child_process";
import { appendFileSync } from "node:fs";
for (const name of ["spawnSync", "execFileSync"] as const) {
  const original = childProcess[name];
  spyOn(childProcess, name).mockImplementation((...args: unknown[]) => {
    appendFileSync(process.env.FINISH_TRACE_LOG!, JSON.stringify({ boundary: "start", name, argv: args.slice(0, 2), at: Date.now() }) + "\n");
    const result = (original as (...args: unknown[]) => unknown)(...args);
    appendFileSync(process.env.FINISH_TRACE_LOG!, JSON.stringify({ boundary: "end", name, argv: args.slice(0, 2), at: Date.now() }) + "\n");
    return result;
  });
}
