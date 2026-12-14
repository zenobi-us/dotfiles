import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { watch } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const artifact = import.meta.dir;
const source = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts';
const ajv = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/node_modules/.bun/ajv@8.20.0/node_modules/ajv/dist/ajv.js';
const built = await Bun.build({
  stdin: undefined,
  entrypoints: [join(artifact, 'check-publication-driver.ts')],
  target: 'bun', outdir: artifact,
  naming: 'check-publication-driver.bundle.js',
  plugins: [{ name: 'owned-ajv-resolution', setup(build) {
    build.onResolve({ filter: /^ajv@/ }, () => ({ path: ajv }));
    build.onResolve({ filter: /^selection-source$/ }, () => ({ path: source }));
  }}],
});
if (!built.success) throw new Error(built.logs.join('\n'));
const child = Bun.spawn([process.execPath, join(artifact, 'check-publication-driver.bundle.js')], { stdout: 'inherit', stderr: 'inherit' });
process.exitCode = await child.exited;
