import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { parsePolicy, resolvePhasePolicy, modelVerification, POLICY_PHASES } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-08-documentation/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.ts';
import { moduleFiles } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-08-documentation/docs/website/src/lib/module-files.ts';
const root = process.cwd();
const git = (...args: string[]) => {
  const p = Bun.spawnSync(['git', ...args]);
  assert.equal(p.exitCode, 0, p.stderr.toString());
  return p.stdout.toString();
};
const exists = (object: string) => Bun.spawnSync(['git', 'cat-file', '-e', object]).exitCode === 0;
const source = git('rev-parse', 'HEAD').trim();
const before = '642d9403d8241022dc39c1c2853db7647dfe90f3^';
console.log({ source, tree: git('rev-parse', 'HEAD^{tree}').trim() });
function mq(doc: string, format: string, query: string, aggregate = false) {
  const p = Bun.spawnSync(['mq', '--allow-http-import', '--lockfile', `${import.meta.dir}/mq.lock`, '-I', format, '-F', 'json', ...(aggregate ? ['-A'] : []), `import "github.com/harehare/okf.mq" | ${query}`], { stdin: Buffer.from(doc) });
  assert.equal(p.exitCode, 0, p.stderr.toString());
  return JSON.parse(p.stdout.toString());
}
const worktree = 'mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree';
const blocks = mq(git('show', `${source}:${worktree}/references/configuration.md`), 'markdown', 'pluck(.code("toml").value)', true);
assert.equal(blocks.length, 2);
const policy = parsePolicy(blocks[0]);
const withOptIn = parsePolicy(blocks.join('\n\n'));
assert.equal(modelVerification(withOptIn, 'claude'), 'lifecycle');
assert.equal(modelVerification(withOptIn, 'omp'), 'live');
assert.deepEqual(Object.keys(policy.aliases.steady).sort(), ['omp', 'pi']);
const caller = { model: 'inspection-only', provider: 'test' };
const choices = POLICY_PHASES.map((p) => resolvePhasePolicy(policy, p, 'omp', caller));
assert.deepEqual(choices.map((p) => p.selection?.model), ['gpt-6.1-sol', caller.model, 'gpt-6.1-sol', 'gpt-6.1-sol', caller.model]);
assert.deepEqual(choices.map((p) => p.provenance), ['phase', 'phase', 'defaults', 'phase', 'phase']);
assert.match(choices[0].instructions, /Preserve unrelated changes\.\n\nRun focused checks\./);
assert.equal(choices[2].instructions, policy.defaults.instructions);
assert.deepEqual(resolvePhasePolicy(policy, 'fix', 'pi').selection, policy.aliases.steady.pi);
assert.equal(resolvePhasePolicy(policy, 'review', 'omp').runtime_identity_required, true);
console.log('Both committed TOML examples and all five phase selections passed the owner parser.');
const linked = (ref: string, path: string): string[] => !exists(`${ref}:${path}`) ? [] : mq(git('show', `${ref}:${path}`), 'raw', 'let doc = okf::okf_parse(.) | okf::okf_extract_links(doc["body"])').map((l: { url: string }) => l.url);
const headings = (path: string) => mq(git('show', `${source}:${path}`), 'markdown', 'pluck(.h.value)', true).map((h: string) => h.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-'));
const siteRoutes = new Set<string>();
let fileLinks = 0;
const paths = git('diff', '--name-only', before, source, '--', '*.md').trim().split('\n');
for (const doc of paths) {
  const previous = new Set(linked(before, doc));
  for (let link of new Set(linked(source, doc))) {
    if (previous.has(link)) continue;
    const prefix = 'https://github.com/zenobi-us/dotfiles/blob/master/';
    const absoluteRepo = link.startsWith(prefix);
    if (absoluteRepo) link = link.slice(prefix.length);
    else if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(link)) continue;
    else if (link.startsWith('/')) { siteRoutes.add(link); continue; }
    const [url, fragment] = link.split('#');
    const filename = url ? resolve(root, absoluteRepo ? '.' : dirname(doc), decodeURIComponent(url)).slice(root.length + 1) : doc;
    assert.ok(exists(`${source}:${filename}`), `${doc}: ${link} does not resolve to a committed object`);
    if (fragment && filename.endsWith('.md')) assert.ok(headings(filename).includes(decodeURIComponent(fragment)), `${doc}: heading ${fragment} missing in ${filename}`);
    console.log(`${doc} -> ${filename}${fragment ? '#'+fragment : ''}`);
    fileLinks++;
  }
}
for (const route of siteRoutes) {
  const response = await fetch(`${process.env.PREVIEW}/dotfiles${route}`);
  assert.equal(response.status, 200, route);
  console.log(`${route}: ${response.status}`);
}
const modules = moduleFiles(resolve(root, 'mise/conf.d'));
assert.ok(modules.find((m) => m.id === 'devtools-agent')?.items.some((i) => i.href === '/bundles/developer/'));
const setup = modules.find((m) => m.id === 'shells-tern')?.items[0];
assert.ok(setup && 'readme' in setup);
assert.equal(setup.id, 'tern-setup');
for (const path of [setup.readme, setup.howto, ...setup.sources]) assert.ok(exists(`${source}:mise/conf.d/shells-tern/${path}`));
console.log({ markdownDocuments: paths.length, committedLocalLinks: fileLinks, siteRoutes: [...siteRoutes], discoveredModules: modules.length, ternSources: setup.sources.length });
