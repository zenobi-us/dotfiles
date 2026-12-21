import { mkdtemp, copyFile, readFile, symlink, mkdir, lstat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
const evidence = dirname(fileURLToPath(import.meta.url));
const source = process.cwd();
const out = await mkdtemp(join(evidence, 'candidate-run-'));
const harness = resolve(evidence, '../parent-review-0005/verify.py');
await copyFile(harness, join(out, 'verify.py'));
const dependencies = join(source, 'mise/conf.d/devtools-agent/bundles/agent-core/node_modules');
await mkdir(dependencies, { recursive: true });
try { await lstat(join(dependencies, 'ajv')); } catch (error) {
  if (error.code !== 'ENOENT') throw error;
  await symlink('/home/zenobius/.omp/agent/bundles/agent-core/node_modules/ajv', join(dependencies, 'ajv'), 'dir');
}
for (const phase of ['prepare', 'run']) {
  const result = spawnSync('mise', ['exec', '--', 'python3', join(out, 'verify.py'), phase, source], { cwd: source, encoding: 'utf8' });
  await Bun.write(join(out, phase + '.stdout.log'), result.stdout ?? '');
  await Bun.write(join(out, phase + '.stderr.log'), result.stderr ?? '');
  console.log(JSON.stringify({ phase, cwd: source, evidence: out, status: result.status, error: result.error?.message }));
  if (result.status !== 0 || result.error) process.exit(result.status || 1);
}
const probe = JSON.parse(await readFile(join(out, 'hook-probe.json'), 'utf8'));
const original = JSON.parse(await readFile(resolve(evidence, '../parent-review-0005/before.json'), 'utf8'));
const excludedMatch = isDeepStrictEqual(original.excluded, probe.after.excluded);
const summary = { source, source_commit: probe.source_commit, source_tree: probe.source_tree, cases: probe.records.length, assertions: Object.keys(probe.checks).length, all_passed: probe.all_passed, excluded_files: Object.keys(probe.after.excluded).length, review_excluded_match: excludedMatch, host_limit: probe.host_limit, evidence: out };
await Bun.write(join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
if (!probe.all_passed || !excludedMatch) process.exit(1);
