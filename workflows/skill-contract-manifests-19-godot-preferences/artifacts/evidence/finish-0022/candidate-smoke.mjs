import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, readdir, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const candidate = process.cwd();
const godot = join(candidate, 'mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot');
const owner = join(godot, 'godot-mentor/scripts/preferences.ts');
const hook = join(godot, 'project/scripts/session_start.sh');
const contracts = '/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts';
const temporary = await mkdtemp(join(tmpdir(), 'godot-integration-19-'));
const home = join(temporary, 'home');
const project = join(temporary, 'game');
const directory = join(home, '.godot-prompter/state');
const file = join(directory, createHash('sha256').update(project).digest('hex').slice(0, 16) + '.json');
const commands = [];
const fixtures = [];
const environment = { ...process.env, HOME: home, MISE_BUN_VERSION: '1.4.4', MISE_DATA_DIR: '/home/zenobius/.local/share/mise' };

async function run(argv, { cwd = '/tmp', env = environment, expected = 0 } = {}) {
  const child = Bun.spawn(argv, { cwd, env, stdout: 'pipe', stderr: 'pipe' });
  const [exit_code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
  commands.push({ argv, cwd, HOME: env.HOME, exit_code, expected_exit: expected, stdout, stderr });
  assert.equal(exit_code, expected, `${argv.join(' ')}\n${stderr}`);
  return stdout;
}
async function exists(path) {
  try { await access(path); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
const preference = (operation, target, patch, options) => run([process.execPath, owner, operation, target, ...(patch === undefined ? [] : [JSON.stringify(patch)])], options);

try {
  await run([process.execPath, 'test', join(godot, 'godot-mentor/scripts/preferences.test.ts')], { cwd: candidate, env: process.env });
  await run(['bash', '-n', hook], { cwd: candidate, env: process.env });
  await mkdir(project, { recursive: true });
  await mkdir(directory, { recursive: true });
  await writeFile(join(project, 'project.godot'), '[application]\nconfig/name="Integration acceptance"\n');
  const extra = { nested: ['authored', 42, true, null], text: 'preserve' };
  const records = [
    ['current', { schemaVersion: 'godot-project-preferences/v1', project, mode: 'mentor', level: 'beginner', language: 'gdscript', extra }],
    ['legacy mentor', { project, mode: 'mentor', level: 'intermediate', language: 'csharp', extra }],
    ['legacy refusal', { project, section_offer: 'declined', extra }],
  ];
  for (const [name, record] of records) {
    const original = JSON.stringify(record, null, 2) + '\n';
    await writeFile(file, original);
    assert.deepEqual(JSON.parse(await preference('read', project)), record);
    assert.equal(await readFile(file, 'utf8'), original);
    const shell = await run(['bash', hook], { cwd: project });
    JSON.parse(shell);
    assert.equal(shell.includes('Mentor state file for this project:'), record.mode === 'mentor');
    assert.equal(await readFile(file, 'utf8'), original);
    await preference('merge', project + '/./', { language: 'csharp' });
    const persisted = JSON.parse(await readFile(file, 'utf8'));
    assert.deepEqual(persisted, { ...record, schemaVersion: 'godot-project-preferences/v1', language: 'csharp' });
    fixtures.push({ name, original: record, persisted });
  }
  for (const [name, record] of [
    ['unknown identity', { schemaVersion: 'godot-project-preferences/v99', project, mode: 'mentor', extra }],
    ['explicit legacy identity', { schemaVersion: 'godot-project-preferences-legacy/v1', project, mode: 'mentor', extra }],
    ['collision', { schemaVersion: 'godot-project-preferences/v1', project: join(temporary, 'other-game'), mode: 'mentor', extra }],
  ]) {
    const original = JSON.stringify(record, null, 2) + '\n';
    await writeFile(file, original);
    await preference('read', project, undefined, { expected: 1 });
    assert.equal(await readFile(file, 'utf8'), original);
    await preference('merge', project, { mode: 'normal' }, { expected: 1 });
    assert.equal(await readFile(file, 'utf8'), original);
    fixtures.push({ name, unchanged: true, persisted: record });
  }
  const repository = join(temporary, 'repository');
  const nestedProject = join(repository, 'source');
  const repositoryHome = join(repository, 'personal');
  await mkdir(nestedProject, { recursive: true });
  await mkdir(repositoryHome, { recursive: true });
  await writeFile(join(nestedProject, 'project.godot'), '[application]\nconfig/name="Nested acceptance"\n');
  await run(['git', 'init', '--quiet', repository]);
  await preference('merge', nestedProject, { mode: 'mentor' }, { env: { ...environment, HOME: repositoryHome }, expected: 1 });
  assert.equal(await exists(join(repositoryHome, '.godot-prompter/state')), false);
  const externalHome = join(temporary, 'external-home');
  const linkedTarget = join(repository, 'private-state');
  await mkdir(join(externalHome, '.godot-prompter'), { recursive: true });
  await mkdir(linkedTarget, { recursive: true });
  await symlink(linkedTarget, join(externalHome, '.godot-prompter/state'), 'dir');
  await preference('merge', nestedProject, { mode: 'mentor' }, { env: { ...environment, HOME: externalHome }, expected: 1 });
  assert.deepEqual(await readdir(linkedTarget), []);
  fixtures.push({ name: 'repository containment', direct_home_created_state: false, symlink_target_created_state: false });
  for (const skill of ['godot-mentor', 'godot-brainstorming', 'project']) {
    await run([contracts, 'validate', '--skill', join(godot, skill)], { env: process.env });
    for (const contract of ['godot-project-preferences/v1', 'godot-project-preferences-legacy/v1']) {
      await run([contracts, 'resolve', '--skill', join(godot, skill), '--contract', contract], { env: process.env });
    }
  }
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify({ candidate, commands, fixtures }, null, 2));
  await rm(temporary, { recursive: true, force: true });
}
