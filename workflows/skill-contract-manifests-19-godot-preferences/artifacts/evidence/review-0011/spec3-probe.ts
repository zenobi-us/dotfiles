// Review-only reproducer. Exit 1 means the repository-storage boundary is still broken.
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, symlinkSync, rmSync } from "node:fs";
const owner = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts";
const root = mkdtempSync("/tmp/godot-spec3-");
const repository = `${root}/game-repository`, project = `${repository}/source`;
const directHome = `${repository}/personal`, linkedHome = `${root}/external-home`, linkedTarget = `${repository}/other-personal`;
try {
  for (const directory of [project, directHome, `${linkedHome}/.godot-prompter`, linkedTarget]) mkdirSync(directory, { recursive: true });
  writeFileSync(`${project}/project.godot`, "[application]\n");
  const init = Bun.spawnSync(["git", "init", "--quiet", repository]);
  if (init.exitCode !== 0) throw new Error(init.stderr.toString());
  symlinkSync(linkedTarget, `${linkedHome}/.godot-prompter/state`);
  const observations = [];
  for (const [name, home] of [["direct HOME", directHome], ["symlinked state directory", linkedHome]]) {
    const env = { ...process.env, HOME: home };
    const path = Bun.spawnSync([process.execPath, owner, "path", project], { cwd: "/tmp", env });
    if (path.exitCode !== 0) throw new Error(path.stderr.toString());
    const file = path.stdout.toString().trim();
    const merge = Bun.spawnSync([process.execPath, owner, "merge", project, '{"mode":"mentor"}'], { cwd: "/tmp", env });
    observations.push({ name, argv: [process.execPath, owner, "merge", project, '{"mode":"mentor"}'], cwd: "/tmp", HOME: home, exit_code: merge.exitCode, expected_exit: 1, stdout: merge.stdout.toString(), stderr: merge.stderr.toString(), file, exists: existsSync(file), persisted: existsSync(file) ? readFileSync(file, "utf8") : null });
  }
  console.log(JSON.stringify(observations, null, 2));
  if (observations.some(item => item.exit_code === 0 || item.exists)) process.exitCode = 1;
} finally { rmSync(root, { recursive: true, force: true }); }
