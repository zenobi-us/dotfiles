import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const repo = process.cwd();
const skill = join(repo,'mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer');
const router = join(skill,'scripts/router.ts');
const shared = join(repo,'mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts');
const dir = mkdtempSync(join(tmpdir(),'spec-axis-faction-'));
const checks: unknown[]=[];
function run(args:string[], expected:number, entry=router) {
 const r=Bun.spawnSync([entry,...args],{cwd:'/tmp'});
 const out={args,exit:r.exitCode,stdout:r.stdout.toString(),stderr:r.stderr.toString()};
 if(r.exitCode!==expected) throw new Error(JSON.stringify(out));
 checks.push(out); return out;
}
function example(name:string){
 const r=Bun.spawnSync(['mise','exec','--','mq','--allow-http-import','--lockfile','/tmp/spec-axis-mq.lock','-I','raw','-F','raw','import "github.com/harehare/okf.mq" | .',join(skill,'examples',name+'.md')]);
 if(r.exitCode) throw new Error(r.stderr.toString()); return r.stdout.toString();
}
const current=example('current'), historical=example('historical');
const request=join(dir,'note.json');writeFileSync(request,JSON.stringify({note:'Approved consequence.'}));
const put=(name:string,s:string)=>{const p=join(dir,name+'.md');writeFileSync(p,s);return p;};
function equal(p:string,s:string){if(readFileSync(p,'utf8')!==s)throw new Error('Bytes differ: '+p);}
const draft=put('draft',current),created=join(dir,'created.md');
run(['create',draft,created],0);equal(created,current);
run(['create',draft,created],1);equal(created,current);
for (const [label,s,contract] of [['current',current,'faction-record/v2'],['historical',historical,'faction-record/v1'],['bom-crlf','\uFEFF'+historical.replaceAll('\n','\r\n'),'faction-record/v1']]) {
 const p=put(label,s);const read=run(['read',p],0);if(JSON.parse(read.stdout).contract!==contract)throw Error('Wrong identity');equal(p,s);
 run(['append-note',p,request],0);
 const nl=s.includes('\r\n')?'\r\n':'\n';
 const upgraded=contract==='faction-record/v1'?s.replace('---'+nl,'---'+nl+'schemaVersion: faction-record/v2'+nl):s;
 equal(p,upgraded+nl+'Approved consequence.'+nl);
 const saved=readFileSync(p,'utf8');run(['upgrade',p],0);equal(p,saved);
}
const cases={unknown:historical.replace('---\n','---\nschemaVersion: faction-record/v99\n'),conflict:current.replace('---\n','---\nschema: other/v1\n'),duplicate:historical.replace('kind: faction','kind: faction\nkind: place'),local:'---\nname: Local template\n---\nProse\n',immutable:historical.replace('---\n','---\nimmutable: true\n'),plain:'Normal prose without metadata.\n',bad_request:historical};
for(const [name,s] of Object.entries(cases)) {const p=put(name,s);if(name==='bad_request')writeFileSync(request,'{"note":"approved","agenda":"replace"}');run(['append-note',p,request],1);equal(p,s);}
writeFileSync(request,'{"note":"Approved consequence."}');
mkdirSync(join(dir,'evidence'));symlinkSync(join(dir,'evidence'),join(dir,'alias'));
const immutable=join(dir,'evidence','faction.md');writeFileSync(immutable,historical);run(['upgrade',join(dir,'alias','faction.md')],1);equal(immutable,historical);
run(['create',draft,join(dir,'alias','new.md')],1);
const bulk=put('bulk',historical),selection=join(dir,'selected.json');writeFileSync(selection,JSON.stringify([bulk,immutable]));
const br=run(['bulk-upgrade','--skill',skill,'--owner','file:scripts/owner.ts','--artifacts',selection],1,shared);if(JSON.parse(br.stdout).status!=='partial')throw Error('Wrong bulk status');equal(bulk,historical.replace('---\n','---\nschemaVersion: faction-record/v2\n'));equal(immutable,historical);
const malformed=put('surrogate',current);writeFileSync(request,'{"note":"bad \\ud800 text"}');const sr=Bun.spawnSync([router,'append-note',malformed,request],{cwd:'/tmp'});checks.push({case:'surrogate',exit:sr.exitCode,stdout:sr.stdout.toString(),stderr:sr.stderr.toString(),replacementPersisted:readFileSync(malformed,'utf8').includes('\ufffd')});
console.log(JSON.stringify({dir,checks},null,2));
