import {join} from 'node:path';
const art=import.meta.dir, tmp='/var/home/zenobius/.cache/idea-goal.FYfrvk';process.env.TMPDIR=tmp;
const fix=await Bun.file(join(art,'fixture-path.txt')).text();
const owner='/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-04-grilling/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts';
let n=0; const obs:any={};
async function call(c:string,operation:string,request?:any){const id=`${++n}-${c}-${operation.replaceAll(' ','-')}`;const args=operation.split(' ');if(request){const file=join(art,id+'-request.json');await Bun.write(file,JSON.stringify(request,null,2));args.push('--request',file)}const p=Bun.spawn([owner,...args,'--repository',join(fix,c)],{env:{...process.env,TMPDIR:tmp},stdout:'pipe',stderr:'pipe'});const text=await new Response(p.stdout).text(),err=await new Response(p.stderr).text();const exit=await p.exited;await Bun.write(join(art,id+'-result.json'),text);await Bun.write(join(art,id+'-stderr.txt'),err);console.log(id,exit,text.slice(0,100));let result;try{result=JSON.parse(text)}catch{throw Error(text+err)}if(!result.ok)throw Error(JSON.stringify(result));return result;}
const sel={idea_ref:'tracker/ideas/pressure.md',concept_ids:['retention']};
async function snapshot(c:string,p:any,base:any,status:string,prior?:any){const record={schemaVersion:'tracker-exploration/v2',id:`${c.toLowerCase()}-${status}-${n}`,kind:'grilling',title:'Retention interview',selection:p.selection,meanings:p.meanings,status,turns:[],conclusions:[],suggestions:[],...base,...(prior?{previous:{id:prior.exploration.id,sha256:prior.exploration.sha256}}:{})};return call(c,'exploration persist',record)}
try{
const a=JSON.parse(await Bun.file(join(art,'A-prepare-result.json')).text());
let ar=await snapshot('A',a,{turns:[{concept_id:'retention',question:'When should notes be deleted?'}]},'running');
ar=await snapshot('A',a,{turns:ar.exploration.record.turns},'interrupted',ar);obs.A={snapshot:ar.exploration,status:await call('A','exploration status',{idea_ref:sel.idea_ref})};
let b=await call('B','exploration prepare',sel);
const research=await call('B','exploration persist',{schemaVersion:'tracker-exploration/v1',id:'retention-research',kind:'research',title:'Simulated retention evidence',selection:b.selection,status:'completed',findings:[{concept_id:'retention',summary:'Simulated scenario recommends deleting notes after seven days; user intent remains unknown.',citations:[{title:'Simulated retention source',url:'https://example.org/retention'}]}],questions:[{concept_id:'retention',question:'When should notes be deleted?'}]});
await call('B','exploration read',{idea_ref:sel.idea_ref,id:research.exploration.id});await call('B','exploration attach',{idea_ref:sel.idea_ref,id:research.exploration.id,expected_sha256:research.exploration.sha256});
b=await call('B','exploration prepare',sel);await call('B','exploration status',{idea_ref:sel.idea_ref});
let br=await snapshot('B',b,{turns:[{concept_id:'retention',question:'When should notes be deleted?'}]},'running');
const turns=[{concept_id:'retention',question:'When should notes be deleted?',answer:{text:'Never delete notes.',source:'simulated-scenario:B'}}];
br=await snapshot('B',b,{turns},'running',br);
const conclusions=[{concept_id:'retention',text:'Retain notes indefinitely.',resolves:[{ref:research.exploration.ref,exploration_id:research.exploration.id}]}];
br=await snapshot('B',b,{turns,conclusions},'proposed',br);
conclusions[0].confirmation={approved:true,question:'Do you confirm retention indefinitely and resolution of this research question?',answer:{text:'Yes, confirmed.',source:'simulated-scenario:B'}};
br=await snapshot('B',b,{turns,conclusions},'confirmed',br);
const resolved=await call('B','exploration resolve',{idea_ref:sel.idea_ref,id:br.exploration.id,expected_sha256:br.exploration.sha256});
await call('B','exploration read',{idea_ref:sel.idea_ref,id:br.exploration.id});const status=await call('B','exploration status',{idea_ref:sel.idea_ref});const idea=await call('B','read --idea pressure');obs.B={resolved,status,idea};
obs.C={before:idea};
}catch(e){obs.error=String(e)}
await Bun.write(join(art,'observations.json'),JSON.stringify(obs,null,2));
