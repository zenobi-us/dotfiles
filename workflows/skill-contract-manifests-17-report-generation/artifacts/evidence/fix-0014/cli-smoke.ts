import { mkdtemp, readdir, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const scripts = resolve('mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts');
const root = await mkdtemp(join(tmpdir(), 'fix-0014-'));
const marker = '<meta name="schemaVersion" content="html-evidence-report/v1">';
async function command(name: string, args: string[], expected: number) {
  const argv = [join(scripts, name), ...args];
  const p = Bun.spawn(argv, {cwd: tmpdir(), stdout:'pipe', stderr:'pipe'});
  const [stdout, stderr, exit_code] = await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);
  console.log(JSON.stringify({argv,cwd:tmpdir(),exit_code,stdout,stderr}));
  if(exit_code !== expected) throw new Error(`Expected ${expected}`);
}
async function hashes(dir: string) {
  const rows: string[] = [];
  for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})) {
    if(entry.isFile()) { const path=join(entry.parentPath,entry.name); rows.push(new Bun.CryptoHasher('sha256').update(await Bun.file(path).arrayBuffer()).digest('hex')+'  '+path.slice(dir.length+1)); }
  }
  return rows.sort().join('\n');
}
try {
  const original = join(root,'original');
  await command('new-report.ts',[original,'Semantic attribute smoke &mdash; portable evidence'],0);
  const page = join(original,'index.html');
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9WQAAAAASUVORK5CYII=','base64');
  for(const name of ['10-example.png','20-example.png','21-example.png']) await Bun.write(join(original,'shots',name),pixel);
  await Bun.write(join(original,'files/test-plan.txt'),'Authored companion remains unchanged.\n');
  await Bun.write(page,(await Bun.file(page).text()).replaceAll('short claim','recorded result').replaceAll('Plain description of the screenshot','Fixture pixel').replaceAll('width="1200" height="556"','width="1" height="1"').replaceAll('files/test-plan.md','files/test-plan.txt'));
  async function check(dir: string, label: string, expected: number, cli=false) {
    const before=await hashes(dir);
    await command(cli?'report-cli.ts':'validate-report.ts',cli?['validate',join(dir,'index.html')]:[join(dir,'index.html')],expected);
    const after=await hashes(dir);
    if(before!==after) throw new Error('Package mutation: '+label);
    console.log(label+' unchanged complete sorted SHA256 inventory:\n'+after);
  }
  await check(original,'current',0);
  const moved=join(root,'relocated'); await cp(original,moved,{recursive:true}); await rm(original,{recursive:true});
  await check(moved,'relocated current CLI',0,true);
  const movedPage=join(moved,'index.html'); const current=await Bun.file(movedPage).text();
  for(const [label,html,expected] of [
    ['historical',current.replace(marker,''),0],
    ['external encoded citation',current.replace('</body>','<a href="https&colon;&sol;&sol;example.org/?a=1&amp;b=2">Source</a></body>'),0],
    ['encoded refresh',current.replace('<head>','<head><meta http-equiv="refr&#x65;sh" content="0;url=https://example.org/">'),1],
    ['encoded future metadata',current.replace(marker,'<meta name="schemaVers&#x69;on" content="html-evidence-report/v99">'),1],
  ] as const) { await Bun.write(movedPage,html); await check(moved,label,expected,true); }
} finally { await rm(root,{recursive:true,force:true}); console.log('Removed owned temporary report package.'); }
