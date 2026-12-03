import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const skill = join(process.cwd(), 'mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer');
const router = join(skill, 'scripts/router.ts');
const dir = mkdtempSync(join(tmpdir(), 'faction-fix-smoke-'));
const checks: unknown[] = [];
function run(args: string[], expected: number) {
  const r = Bun.spawnSync([router, ...args], { cwd: '/tmp' });
  const result = { argv: [router, ...args], cwd: '/tmp', exit_code: r.exitCode, stdout: r.stdout.toString(), stderr: r.stderr.toString() };
  checks.push(result);
  assert.equal(r.exitCode, expected, JSON.stringify(result));
  return JSON.parse(result.stdout || '{}');
}
try {
  const request = join(dir, 'note.json');
  const note = 'Approved: \uD834\uDD1E \uD840\uDC00 e\u0301 \uFFFD remain exact.';
  for (const name of ['current', 'historical']) {
    const original = readFileSync(join(skill, 'examples', name + '.md'), 'utf8');
    const content = name === 'historical' ? '\uFEFF' + original.replaceAll('\n', '\r\n') : original;
    const path = join(dir, name + '.md');
    writeFileSync(path, content);
    assert.equal(run(['read', path], 0).contract, name === 'current' ? 'faction-record/v2' : 'faction-record/v1');
    assert.deepEqual(readFileSync(path), Buffer.from(content));
    for (const malformed of ['\uD800', '\uDBFF', '\uDC00', '\uDFFF', '\uDC00\uD800', '\uD834\uDD1E\uD800']) {
      writeFileSync(request, JSON.stringify({ note: malformed }));
      run(['append-note', path, request], 1);
      assert.deepEqual(readFileSync(path), Buffer.from(content));
    }
    writeFileSync(request, JSON.stringify({ note }));
    assert.equal(run(['append-note', path, request], 0).status, 'completed');
    const nl = name === 'historical' ? '\r\n' : '\n';
    const upgraded = name === 'historical' ? content.replace('---\r\n', '---\r\nschemaVersion: faction-record/v2\r\n') : content;
    const expected = Buffer.from(upgraded + nl + note + nl);
    assert.deepEqual(readFileSync(path), expected);
    run(['upgrade', path], 0);
    assert.deepEqual(readFileSync(path), expected);
  }
  const created = join(dir, 'created.md');
  run(['create', join(skill, 'examples/current.md'), created], 0);
  assert.deepEqual(readFileSync(created), readFileSync(join(skill, 'examples/current.md')));
  const upgrade = join(dir, 'upgrade.md');
  const old = readFileSync(join(skill, 'examples/historical.md'), 'utf8');
  writeFileSync(upgrade, old);
  run(['upgrade', upgrade], 0);
  assert.deepEqual(readFileSync(upgrade), Buffer.from(old.replace('---\n', '---\nschemaVersion: faction-record/v2\n')));
  console.log(JSON.stringify({ status: 'passed', checks }, null, 2));
} finally { rmSync(dir, { recursive: true, force: true }); }
