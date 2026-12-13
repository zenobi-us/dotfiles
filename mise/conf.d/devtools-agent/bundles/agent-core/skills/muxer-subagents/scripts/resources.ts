// Records run-owned processes without signalling them. PID, boot and start ticks
// distinguish an exited process from an unrelated process that reuses its PID.
// Linux reads /proc. macOS and Windows read a whole process-table snapshot.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, readlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { readRun, runSignalPath } from "./signals.ts";
import { readRecord, replaceFile, validateRecord, assertRunPath } from "./records.ts";

export interface OwnedProcess {
  pid: number;
  bootId: string;
  startTicks: string;
  command: string;
  cwd?: string;
  state: "running" | "stopped" | "unconfirmed";
}

export interface ResourceObservation {
  schemaVersion: "muxer-resources/v2";
  runId: string;
  observedAt: string;
  shutdown: "pending" | "confirmed" | "unconfirmed";
  processes: OwnedProcess[];
}

export interface ProcessSnapshot extends OwnedProcess {
  parentPid: number;
}

// A narrow process-filesystem seam keeps permission and exit races testable
// without replacing the durable run-record filesystem.
export interface ProcessAccess {
  readFile(path: string): Promise<string>;
  readdir(): Promise<string[]>;
  readlink(path: string): Promise<string>;
}

// Platforms without /proc list every process at once. Their environments are
// unreadable, so ownership comes from the registered launcher and its descendants.
export interface ProcessSnapshotSource {
  kind: "snapshot";
  snapshot(): Promise<{ bootId: string; processes: ProcessSnapshot[] }>;
}

const processAccess: ProcessAccess = {
  readFile: path => readFile(path, "utf8"),
  readdir: () => readdir("/proc"),
  readlink,
};

function defaultProcessSource(): ProcessAccess | ProcessSnapshotSource {
  // The query process is a child of the observer, so it is excluded by its PID.
  if (process.platform === "win32") {
    return { kind: "snapshot", snapshot: async () => {
      const query = capture("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_SNAPSHOT]);
      return parseWindowsSnapshot(query.stdout, query.pid);
    } };
  }
  if (process.platform === "darwin") {
    return { kind: "snapshot", snapshot: async () => {
      const query = capture("ps", ["-A", "-o", "pid=,ppid=,stat=,lstart=,comm="]);
      return parseDarwinSnapshot(query.stdout, capture("sysctl", ["-n", "kern.boottime"]).stdout, query.pid);
    } };
  }
  return processAccess;
}

// The launcher registers its own PID in process; older shell launchers registered as the parent.
function isLauncher(pid: number, launcherPid: number | undefined, runId: string): boolean {
  return pid === launcherPid && process.env.MUXER_SUBAGENT_RUN_ID === runId && (pid === process.ppid || pid === process.pid);
}

interface ProcessView {
  bootId: string;
  snapshots: Map<number, ProcessSnapshot>;
  claimed: ProcessSnapshot[];
  complete: boolean;
  absent(pid: number): Promise<"stopped" | "unconfirmed">;
}

export async function observeResources(
  runId: string,
  launcherPid?: number,
  access: ProcessAccess | ProcessSnapshotSource = defaultProcessSource(),
): Promise<ResourceObservation> {
  await readRun(runId);
  const path = join(dirname(runSignalPath(runId)), "resources.json");
  let previous: ResourceObservation | undefined;
  try {
    const record = await readRecord(path);
    validateRecord(record, "muxer-resources", runId);
    previous = record as unknown as ResourceObservation;
  }
  catch (error) { if (!isMissing(error)) throw error; }
  const owned = new Map((previous?.processes ?? []).map(item => [identity(item), item]));
  // Separate immutable identities prevent simultaneous launcher and parent
  // observations from erasing each other's newly discovered processes.
  for (const entry of await readdir(dirname(path))) {
    if (!/^owned-[0-9a-f-]+-\d+-\d+\.json$/.test(entry)) continue;
    const record = await readRecord(join(dirname(path), entry));
    validateRecord(record, "muxer-owned-process", runId);
    if (entry !== `owned-${record.bootId}-${record.pid}-${record.startTicks}.json`) throw new Error("Process identity does not match filename");
    const { schemaVersion: _, runId: __, ...item } = record;
    owned.set(identity(item as unknown as OwnedProcess), item as unknown as OwnedProcess);
  }
  let view: ProcessView;
  try {
    view = "kind" in access ? await snapshotView(access, runId, launcherPid) : await procView(access, runId, launcherPid, owned);
  } catch {
    return saveObservation(path, runId, [...owned.values()].map(item => ({ ...item, state: "unconfirmed" })), false);
  }
  const { bootId, snapshots, complete } = view;
  for (const snapshot of view.claimed) owned.set(identity(snapshot), snapshot);
  // Follow live owned ancestors too: a service can deliberately clear its environment.
  let changed = true;
  while (changed) {
    changed = false;
    for (const snapshot of snapshots.values()) {
      const parent = snapshots.get(snapshot.parentPid);
      if (parent && owned.has(identity(parent)) && !owned.has(identity(snapshot))) {
        owned.set(identity(snapshot), snapshot);
        changed = true;
      }
    }
  }
  const processes: OwnedProcess[] = [];
  for (const item of owned.values()) {
    const recordPath = join(dirname(path), `owned-${item.bootId}-${item.pid}-${item.startTicks}.json`);
    await assertRunPath(recordPath);
    const record = { schemaVersion: "muxer-owned-process/v2", runId, ...item };
    validateRecord(record, "muxer-owned-process", runId);
    try { await writeFile(recordPath, `${JSON.stringify(record)}\n`, { flag: "wx", mode: 0o600 }); }
    catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
      validateRecord(await readRecord(recordPath), "muxer-owned-process", runId);
    }
    const current = snapshots.get(item.pid);
    if (item.bootId !== bootId || (current && identity(current) !== identity(item))) {
      processes.push({ ...item, state: "stopped" });
    } else if (current) {
      const { parentPid: _, ...process } = current;
      processes.push(process);
    } else {
      processes.push({ ...item, state: await view.absent(item.pid) });
    }
  }
  return saveObservation(path, runId, processes, complete);
}

// Reading /proc can fail per process, so it tracks which failures matter.
async function procView(access: ProcessAccess, runId: string, launcherPid: number | undefined, owned: ReadonlyMap<string, OwnedProcess>): Promise<ProcessView> {
  const bootId = (await access.readFile("/proc/sys/kernel/random/boot_id")).trim();
  const entries = await access.readdir();
  const snapshots = new Map<number, ProcessSnapshot>();
  const claimed: ProcessSnapshot[] = [];
  let complete = true;
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    try {
      const snapshot = await inspectProcess(pid, bootId, access);
      snapshots.set(pid, snapshot);
      let tagged = false;
      try {
        const environment = await access.readFile(`/proc/${pid}/environ`);
        tagged = environment.split("\0").includes(`MUXER_SUBAGENT_RUN_ID=${runId}`);
      } catch {
        // Unreadable environments do not undo a registered identity or prove
        // ownership of an unrelated process. Its stat still establishes state.
      }
      if (tagged || isLauncher(pid, launcherPid, runId)) claimed.push(snapshot);
    } catch (error) {
      if (!isMissing(error)) {
        const known = [...owned.values()].some(item => item.pid === pid && item.bootId === bootId);
        const tagged = await access.readFile(`/proc/${pid}/environ`)
          .then(environment => environment.split("\0").includes(`MUXER_SUBAGENT_RUN_ID=${runId}`), () => false);
        // Permission failures for arbitrary unrelated processes cannot make a
        // known owner's confirmed exit uncertain.
        if (known || isLauncher(pid, launcherPid, runId) || tagged) complete = false;
      }
    }
  }
  return {
    bootId, snapshots, claimed, complete,
    absent: pid => access.readFile(`/proc/${pid}/stat`).then(() => "unconfirmed" as const, error => isMissing(error) ? "stopped" as const : "unconfirmed" as const),
  };
}

// A whole-table snapshot is complete, so a process absent from it has stopped.
async function snapshotView(source: ProcessSnapshotSource, runId: string, launcherPid: number | undefined): Promise<ProcessView> {
  const { bootId, processes } = await source.snapshot();
  const snapshots = new Map(processes.map(item => [item.pid, item]));
  return {
    bootId, snapshots, complete: true,
    claimed: processes.filter(item => isLauncher(item.pid, launcherPid, runId)),
    absent: async () => "stopped",
  };
}

function capture(command: string, args: string[]): { stdout: string; pid: number } {
  const result = spawnSync(command, args, { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || `${command} exited ${result.status}`);
  return { stdout: result.stdout, pid: result.pid };
}

// Record identities need a UUID-shaped boot id; hashing the boot time gives a stable one.
function bootUuid(boot: string): string {
  const hex = createHash("sha256").update(`boot:${boot}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// FILETIME values exceed 2^53, so PowerShell emits them as strings.
export const WINDOWS_SNAPSHOT = [
  "$boot = \"$((Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToFileTimeUtc())\"",
  "$processes = @(Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = [string]$_.Name; start = if ($_.CreationDate) { \"$($_.CreationDate.ToFileTimeUtc())\" } else { \"0\" } } })",
  "[pscustomobject]@{ boot = $boot; processes = $processes } | ConvertTo-Json -Compress -Depth 3",
].join("; ");

export function parseWindowsSnapshot(text: string, observerPid?: number): { bootId: string; processes: ProcessSnapshot[] } {
  const parsed = JSON.parse(text) as { boot: string; processes: unknown };
  const bootId = bootUuid(String(parsed.boot));
  // ConvertTo-Json writes a one-element array as a bare object.
  const rows = (Array.isArray(parsed.processes) ? parsed.processes : [parsed.processes]) as Array<{ pid: number; ppid: number; name: string; start: string }>;
  return {
    bootId,
    processes: rows.filter(row => row.pid > 0 && row.pid !== observerPid).map(row => ({
      pid: row.pid, parentPid: row.ppid, bootId, startTicks: String(row.start), command: row.name, state: "running" as const,
    })),
  };
}

// `ps -o lstart` prints a five-word C-locale date, such as "Thu Dec 10 10:00:00 2026".
export function parseDarwinSnapshot(ps: string, boottime: string, observerPid?: number): { bootId: string; processes: ProcessSnapshot[] } {
  const boot = /sec = (\d+)/.exec(boottime)?.[1];
  if (!boot) throw new Error("Invalid kern.boottime");
  const bootId = bootUuid(boot);
  const processes: ProcessSnapshot[] = [];
  for (const line of ps.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s+(.*)$/.exec(line);
    if (!match || Number(match[1]) === observerPid) continue;
    const started = Date.parse(match[4]!);
    if (Number.isNaN(started)) throw new Error(`Invalid process start: ${match[4]}`);
    processes.push({
      pid: Number(match[1]), parentPid: Number(match[2]), bootId, startTicks: String(started / 1000),
      command: match[5]!.trim(), state: match[3]!.startsWith("Z") ? "stopped" : "running",
    });
  }
  return { bootId, processes };
}

function identity(process: OwnedProcess): string {
  return `${process.bootId}:${process.pid}:${process.startTicks}`;
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ESRCH");
}

async function inspectProcess(pid: number, bootId: string, access: ProcessAccess): Promise<ProcessSnapshot> {
  const stat = await access.readFile(`/proc/${pid}/stat`);
  const end = stat.lastIndexOf(")");
  const fields = stat.slice(end + 2).trim().split(/\s+/);
  if (end < 0 || !/^\d+$/.test(fields[19] ?? "")) throw new Error("Invalid process start identity");
  const cwd = await access.readlink(`/proc/${pid}/cwd`).catch(() => undefined);
  return {
    pid, bootId, startTicks: fields[19]!, command: stat.slice(stat.indexOf("(") + 1, end),
    parentPid: Number(fields[1]), ...(cwd ? { cwd } : {}),
    state: fields[0] === "Z" || fields[0] === "X" ? "stopped" : "running",
  };
}

async function saveObservation(path: string, runId: string, processes: OwnedProcess[], complete: boolean): Promise<ResourceObservation> {
  const observation: ResourceObservation = {
    schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), processes,
    shutdown: processes.some(item => item.state === "running") ? "pending"
      : complete && processes.length > 0 && processes.every(item => item.state === "stopped") ? "confirmed" : "unconfirmed",
  };
  validateRecord(observation, "muxer-resources", runId);
  await assertRunPath(path);
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(observation)}\n`, { mode: 0o600, flag: "wx" });
  await replaceFile(temporary, path);
  return observation;
}

// Shell launchers register before running the agent, so short-lived agents still
// leave an ownership record. Other entry points use the shared observer directly.
if (import.meta.main) {
  const [runId, pid] = process.argv.slice(2);
  if (!runId || !pid || !/^\d+$/.test(pid) || Number(pid) !== process.ppid || process.env.MUXER_SUBAGENT_RUN_ID !== runId) {
    throw new Error("Launcher registration requires its parent PID and assigned run identity");
  }
  await observeResources(runId, Number(pid));
}
