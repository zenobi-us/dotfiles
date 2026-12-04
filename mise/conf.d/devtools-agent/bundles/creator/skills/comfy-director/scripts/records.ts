#!/usr/bin/env -S mise exec -- bun
// Owns on-disk director records only. Native Comfy status remains externally owned.
import { constants, openSync, closeSync, readFileSync, writeSync, fsyncSync, ftruncateSync, lstatSync, existsSync, realpathSync, mkdirSync, unlinkSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { dlopen, FFIType } from 'bun:ffi';

type Event = Record<string, unknown> & {
  schemaVersion: 'director-event/v1';
  kind: 'submit' | 'resubmit' | 'failure' | 'qc' | 'invalidate' | 'canonical';
  at: string; jobName: string; promptId: string; reason: string;
  previousPromptId?: string; code?: string; verdict?: 'pass' | 'fail';
  findings?: string; affectedPromptIds?: string[]; reference?: string;
};
type Mapping = { jobName: string; promptId: string; line: number };
type State = { mappings: Mapping[]; events: Event[]; qc: Event[]; notes: { path: string; text: string }[] };
const files = ['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md'];
const identityToken = /^(?:schemaVersion|schema|schema_version|contract|contractVersion):?$/;
const marker = '<!-- director-record ';

function main(): void {
  const [command, project, input, ...extra] = process.argv.slice(2);
  if (!['record', 'resume', 'qc'].includes(command) || !project || extra.length || (command === 'record' ? !input : input)) {
    throw new Error('Usage: records.ts record PROJECT EVENT.json | resume PROJECT | qc PROJECT');
  }
  const root = resolve(project);
  checkPath(root, true);
  const paths = files.map(file => join(root, file));
  for (const path of paths) checkPath(path, false);
  const libc = dlopen('libc.so.6', { flock: { args: [FFIType.i32, FFIType.i32], returns: FFIType.i32 } });
  const lock = openSync(root, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    // Cooperating owner commands lock the existing project directory, not a new lock file.
    if (libc.symbols.flock(lock, (command === 'record' ? 2 : 1) | 4) !== 0) throw new Error('Project records are busy; retry after the owning operation finishes');
    run(command, root, paths, input);
  } finally {
    closeSync(lock);
    libc.close();
  }
}

function run(command: string, root: string, paths: string[], input?: string): void {
  const bytes = paths.map(path => existsSync(path) ? readFileSync(path) : Buffer.alloc(0));
  const state = readState(bytes);
  if (command === 'record') {
    const event = validateEvent(JSON.parse(readFileSync(input!, 'utf8')));
    const entry = `${marker}${JSON.stringify(event)} -->\n`;
    const additions = [event.kind === 'submit' || event.kind === 'resubmit' ? `${event.jobName} ${event.promptId}\n` : '', entry, event.kind === 'qc' ? entry : ''].map((addition, index) =>
      Buffer.from(addition && bytes[index].length && bytes[index].at(-1) !== 10 ? '\n' + addition : addition));
    // Use the consumer boundary on the exact bytes we will persist, including separators.
    readState(bytes.map((original, index) => additions[index].length ? Buffer.concat([original, additions[index]]) : original));
    appendRecords(paths, bytes, additions);
    console.log(JSON.stringify({ schemaVersion: 'director-view/v1', kind: 'record', event, source: { project: root, log: 'LOG.md' } }));
    return;
  }
  const jobs = state.mappings.map(mapping => {
    const events = state.events.filter(event => event.promptId === mapping.promptId || event.affectedPromptIds?.includes(mapping.promptId));
    const stale = events.some(event => (event.kind === 'invalidate' || event.kind === 'canonical') && event.affectedPromptIds?.includes(mapping.promptId));
    const lastQC = events.filter(event => event.kind === 'qc' && event.promptId === mapping.promptId).at(-1);
    return { ...mapping, stale, lastQC: lastQC ?? null, events, nativeStatus: 'unobserved', requiresHistoricalReview: !events.some(event => event.kind === 'submit' || event.kind === 'resubmit') || state.notes.some(note => note.text.trim().length > 0) };
  });
  console.log(JSON.stringify({ schemaVersion: 'director-view/v1', kind: command, jobs, events: command === 'qc' ? state.qc : state.events, notes: state.notes, source: { project: root, mapping: files[0], log: files[1], qc: files[2] } }));
}

function checkPath(path: string, directory: boolean, allowMissing = !directory): void {
  const parent = resolve(path, '..');
  if (parent !== path) checkPath(parent, true, allowMissing);
  if (!existsSync(path)) {
    // Detect dangling links too; optional record files and their directories may be absent.
    try { lstatSync(path); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT' && allowMissing) return; throw error; }
  }
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) || realpathSync(path) !== path) {
    throw new Error('Record paths must be direct directories and single-link regular files');
  }
}

function rejectJSONMapping(body: string): void {
  try { JSON.parse(body); } catch { return; }
  throw new Error('JSON mapping representations are unsupported; job_ids.txt requires headerless job_name prompt_id rows');
}

function readState(bytes: Buffer[]): State {
  const mappings: Mapping[] = [];
  const text = new TextDecoder('utf-8', { fatal: true });
  const mappingText = text.decode(bytes[0]);
  // Discriminate representations before whitespace can turn a JSON envelope into two tokens.
  rejectJSONMapping(mappingText);
  for (const [index, line] of mappingText.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    rejectJSONMapping(line);
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 2) throw new Error('job_ids.txt requires exactly job_name and prompt_id per nonblank line');
    if (identityToken.test(parts[0])) throw new Error('Explicit mapping identity headers are unsupported; do not treat them as job names');
    mappings.push({ jobName: parts[0], promptId: parts[1], line: index + 1 });
  }
  const logs = bytes.slice(1).map((body, index) => readLog(text.decode(body), files[index + 1]));
  const state = { mappings, events: logs[0].events, qc: logs[1].events, notes: logs.map(log => log.notes) };
  validateHistory(state);
  return state;
}

function readLog(body: string, path: string): { events: Event[]; notes: { path: string; text: string } } {
  const events: Event[] = [];
  const notes: string[] = [];
  for (const line of body.split(/(?<=\n)/)) {
    if (!line.trimStart().startsWith('<!-- director-record')) { notes.push(line); continue; }
    if (!line.startsWith(marker) || !line.trimEnd().endsWith(' -->')) throw new Error('Malformed director-record envelope');
    events.push(validateEvent(JSON.parse(line.trimEnd().slice(marker.length, -4))));
  }
  return { events, notes: { path, text: notes.join('') } };
}

function validateEvent(value: unknown): Event {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Event must be an object');
  const event = value as Event;
  for (const key of ['schema', 'schema_version', 'contract', 'contractVersion']) {
    if (Object.hasOwn(event, key)) throw new Error('Conflicting reserved event identity field');
  }
  if (event.schemaVersion !== 'director-event/v1') throw new Error('Unsupported event schemaVersion');
  if (!['submit', 'resubmit', 'failure', 'qc', 'invalidate', 'canonical'].includes(event.kind)) throw new Error('Unsupported event kind');
  for (const key of ['at', 'jobName', 'promptId', 'reason'] as const) {
    if (typeof event[key] !== 'string' || !event[key].trim()) throw new Error(`Event ${key} must be a nonempty string`);
  }
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(event.at) || !Number.isFinite(Date.parse(event.at))) throw new Error('Event at must be a UTC timestamp');
  if (new Date(event.at).toISOString() !== (event.at.includes('.') ? event.at : event.at.replace('Z', '.000Z'))) throw new Error('Event at must be a valid calendar timestamp');
  if (identityToken.test(event.jobName)) throw new Error('jobName conflicts with a reserved mapping identity field');
  for (const key of ['jobName', 'promptId', 'previousPromptId'] as const) {
    if (event[key] !== undefined && (typeof event[key] !== 'string' || !/^\S+$/.test(event[key]!))) throw new Error(`Event ${key} must be one nonempty token`);
  }
  if (event.kind === 'resubmit' && !event.previousPromptId) throw new Error('Resubmit requires previousPromptId');
  if (event.kind === 'failure' && (typeof event.code !== 'string' || !event.code.trim())) throw new Error('Failure requires code');
  if (event.kind === 'qc' && (!['pass', 'fail'].includes(event.verdict!) || typeof event.findings !== 'string' || !event.findings.trim())) throw new Error('QC requires pass/fail verdict and frame findings');
  if (event.kind === 'invalidate' || event.kind === 'canonical') {
    if (!Array.isArray(event.affectedPromptIds) || !event.affectedPromptIds.length || event.affectedPromptIds.some(id => typeof id !== 'string' || !/^\S+$/.test(id)) || new Set(event.affectedPromptIds).size !== event.affectedPromptIds.length) throw new Error('Decision requires distinct affectedPromptIds');
  } else if (event.affectedPromptIds !== undefined) throw new Error('Only decisions may invalidate prompt IDs');
  if (event.kind === 'canonical' && (typeof event.reference !== 'string' || !event.reference.trim())) throw new Error('Canonical decision requires reference');
  return event;
}

function validateHistory(state: State): void {
  const identities = new Map<string, Mapping>();
  for (const mapping of state.mappings) {
    if (identities.has(mapping.promptId)) throw new Error('Duplicate prompt_id mapping');
    identities.set(mapping.promptId, mapping);
  }
  const submitted = new Set<string>();
  for (const event of state.events) {
    const mapping = identities.get(event.promptId);
    if (!mapping || mapping.jobName !== event.jobName) throw new Error('Event job identity does not match job_ids.txt');
    if (event.kind === 'submit' || event.kind === 'resubmit') {
      if (submitted.has(event.promptId)) throw new Error('Prompt identity already has a submit event');
      submitted.add(event.promptId);
      if (event.kind === 'resubmit') {
        const previous = identities.get(event.previousPromptId!);
        if (!previous || previous.line >= mapping.line) throw new Error('Resubmit must retain an earlier mapped prompt identity');
      }
    }
    for (const id of event.affectedPromptIds ?? []) if (!identities.has(id)) throw new Error('Decision names an unmapped prompt identity');
  }
  const expected = state.events.filter(event => event.kind === 'qc');
  if (state.qc.some(event => event.kind !== 'qc') || JSON.stringify(expected) !== JSON.stringify(state.qc)) throw new Error('LOG.md QC entries must match qc/QC_LOG.md in order');
}

function appendRecords(paths: string[], originals: Buffer[], additions: Buffer[]): void {
  const handles: { fd: number; size: number; index: number; existed: boolean }[] = [];
  try {
    // Open every destination before appending. A crash can leave a partial tail;
    // readers reject inconsistent QC history rather than infer a successful operation.
    for (let index = 0; index < paths.length; index++) {
      if (!additions[index].length) continue;
      mkdirSync(dirname(paths[index]), { recursive: true });
      const existed = existsSync(paths[index]);
      const fd = openSync(paths[index], constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW, 0o600);
      handles.push({ fd, size: originals[index].length, index, existed });
    }
    for (const { fd, index } of handles) {
      const bytes = additions[index];
      let offset = 0;
      while (offset < bytes.length) offset += writeSync(fd, bytes, offset, bytes.length - offset);
      fsyncSync(fd);
    }
  } catch (error) {
    for (const { fd, size, index, existed } of handles) {
      ftruncateSync(fd, size);
      fsyncSync(fd);
      if (!existed) unlinkSync(paths[index]);
    }
    throw error;
  } finally {
    for (const { fd } of handles) closeSync(fd);
  }
}

try { main(); } catch (error) { console.error(error instanceof Error ? error.message : 'Record operation failed'); process.exitCode = 1; }
