import {test,expect,spyOn} from 'bun:test';
import * as fs from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createRun} from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/signals.ts';
import {saveCheck,readCheck,selectionPath} from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts';
const root=await fs.mkdtemp('/tmp/review-0017-publish-'); process.env.XDG_STATE_HOME=root;
for(const stage of ['changed','failed'] as const) test(`${stage}: atomic, concurrent, strict corruption, filesystem errors`,async()=>{
 const run=await createRun('tern','omp'); const path=selectionPath(run.runId,stage);
 const base={schemaVersion:'muxer-model-check/v1' as const,runId:run.runId,stage,status:'recovery_required' as const,reason:'producer one'};
 const results=await Promise.allSettled([saveCheck(base),saveCheck({...base,reason:'producer two'})]);
 expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1);
 expect(results.filter(x=>x.status==='rejected' && x.reason.code==='EEXIST')).toHaveLength(1);
 const original=await fs.readFile(path,'utf8'); expect(await readCheck(run.runId,stage)).toEqual(JSON.parse(original));
 await expect(saveCheck(base)).rejects.toMatchObject({code:'EEXIST'}); expect(await fs.readFile(path,'utf8')).toBe(original);
 const run2=await createRun('tern','omp'); const target=selectionPath(run2.runId,stage); const record={...base,runId:run2.runId};
 let injected=spyOn(fs,'link').mockRejectedValue(Object.assign(new Error('simulated EIO'),{code:'EIO'}));
 try {await expect(saveCheck(record)).rejects.toMatchObject({code:'EIO'});}finally{injected.mockRestore();}
 expect(await readCheck(run2.runId,stage)).toBeUndefined(); expect((await fs.readdir(dirname(target))).filter(x=>x.endsWith('.tmp'))).toEqual([]);
 const originalWrite=fs.writeFile; injected=spyOn(fs,'writeFile').mockImplementation(async(p,c,o)=>{await originalWrite(p,'{',o);throw Object.assign(new Error('disk full'),{code:'ENOSPC'});});
 try {await expect(saveCheck(record)).rejects.toMatchObject({code:'ENOSPC'});}finally{injected.mockRestore();}
 expect(await readCheck(run2.runId,stage)).toBeUndefined(); expect((await fs.readdir(dirname(target))).filter(x=>x.endsWith('.tmp'))).toEqual([]);
 await originalWrite(target,'{');await expect(readCheck(run2.runId,stage)).rejects.toBeInstanceOf(SyntaxError);
 await expect(saveCheck(record)).rejects.toMatchObject({code:'EEXIST'});expect(await fs.readFile(target,'utf8')).toBe('{');
});
process.on('exit',()=>{ Bun.spawnSync(['rm','-rf',root]); });
