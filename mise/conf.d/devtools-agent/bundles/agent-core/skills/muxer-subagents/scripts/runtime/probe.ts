#!/usr/bin/env -S mise exec -- bun
// The request contains explicit runtime identity from the current host context.
// There is deliberately no cwd discovery or inherited-environment fallback.
import { probeRuntime } from "./live.ts";
if (import.meta.main) {
  try { console.log(JSON.stringify(await probeRuntime(await Bun.stdin.json()))); }
  catch (error) { console.error(String(error)); process.exitCode = 1; }
}
