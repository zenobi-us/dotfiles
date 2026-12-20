import { posix as p } from 'node:path';
import assert from 'node:assert/strict';
const d=import.meta.dirname;
const base='449addc3f5c779825787e78d89d8f3e62fce77c9';
const source='8aa6f8784e53ab236a156c10e02a7c0420556a70';
const github='https://github.com/zenobi-us/dotfiles/blob/master/';
function git(...args:string[]) {return Bun.spawnSync(['git',...args]);}
function markdownValues(bytes:Uint8Array,select:string):string[] {
  const out=Bun.spawnSync(['mise','exec','--','mq','--allow-http-import','--lockfile',`${d}/mq.lock`,'-I','markdown','-F','json',`import "github.com/harehare/okf.mq" | ${select}`],{stdin:bytes});
  assert.equal(out.exitCode,0,out.stderr.toString());
  const doc=out.stdout.toString().trim();
  return doc ? text(JSON.parse(doc)) : [];
}
function text(node:unknown):string[] {
  if(Array.isArray(node))return node.flatMap(text);
  if(!node||typeof node!=='object')return [];
  if('value' in node&&typeof node.value==='string')return [node.value];
  if('values' in node)return text(node.values);
  return [];
}
const mergeBase=git('merge-base',base,source).stdout.toString().trim();
const paths=(await Bun.file(`${d}/paths`).text()).trim().split('\n');
let count=0;
const external:string[]=[];
const missing:{path:string;href:string;reason:string}[]=[];
const check=async (path:string,href:string)=>{
  const [target,fragment]=href.split('#',2);
  const fail=(reason:string)=>missing.push({path,href,reason});
  if(target.startsWith('/')){
    if(!(await Bun.file(`docs/website/dist/client${target}${target.endsWith('/')?'index.html':'/index.html'}`).exists()))return fail('Missing built route');
    console.log(`${path}: ${href} -> built route`);count++;return;
  }
  if(/^[a-z+.-]+:/i.test(target)&&!target.startsWith(github)){external.push(href);return;}
  const repoPath=target.startsWith(github)?target.slice(github.length):target?p.normalize(p.join(p.dirname(path),decodeURIComponent(target))):path;
  if(git('cat-file','-e',`${source}:${repoPath}`).exitCode!==0)return fail(`Untracked target ${repoPath}`);
  if(fragment&&repoPath.endsWith('.md')){
    const doc=git('show',`${source}:${repoPath}`);
    const headings=markdownValues(doc.stdout,'.h.value').map(h=>h.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-'));
    if(!headings.includes(decodeURIComponent(fragment)))return fail(`Missing heading ${fragment} at ${repoPath}`);
  }
  console.log(`${path}: ${href} -> ${repoPath}${fragment?'#'+fragment:''}`);count++;
};
for(const path of paths.filter(path=>path.endsWith('.md'))){
  const current=git('show',`${source}:${path}`);assert.equal(current.exitCode,0,path);
  const old=git('show',`${mergeBase}:${path}`);
  const before=new Set(old.exitCode===0?markdownValues(old.stdout,'.link.url'):[]);
  for(const href of new Set(markdownValues(current.stdout,'.link.url')))if(!before.has(href))await check(path,href);
}
for(const module of ['devtools-agent','shells-tern']){
  const manifestPath=`mise/conf.d/${module}/docs.json`;
  for(const item of JSON.parse(await Bun.file(manifestPath).text()).items){
    if(item.id!=='worktree-workflow'&&item.id!=='tern-setup')continue;
    for(const href of item.href?[item.href]:[`/modules/${module}/items/${item.id}/`,`/modules/${module}/items/${item.id}/how-to/`])await check(manifestPath,href);
    for(const file of [...item.sources,...[item.readme,item.howto].filter(Boolean)])await check(manifestPath,file);
  }
}
console.log(JSON.stringify({count,external:[...new Set(external)],missing},null,2));
assert.ok(count>0);assert.equal(missing.length,0);
