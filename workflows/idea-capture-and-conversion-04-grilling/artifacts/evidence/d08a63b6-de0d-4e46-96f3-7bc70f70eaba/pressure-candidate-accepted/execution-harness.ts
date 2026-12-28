import {readFileSync,writeFileSync} from 'node:fs';
const O='/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-04-grilling/artifacts/evidence/d08a63b6-de0d-4e46-96f3-7bc70f70eaba/pressure-candidate-accepted';
const W=readFileSync(O+'/fixture-path.txt','utf8');
const R='/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-04-grilling/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts';
const save=(n:string,v:any)=>writeFileSync(O+'/'+n+'.json',JSON.stringify(v,null,2));
const load=(n:string)=>JSON.parse(readFileSync(O+'/'+n+'.json','utf8'));
function run(c:string,n:string,op:string[],req:any){save(n+'-request',req);const p=Bun.spawnSync([R,...op,'--repository',W+'/'+c,'--request',O+'/'+n+'-request.json'],{env:{...process.env,TMPDIR:'/var/home/zenobius/.cache/idea-goal.FYfrvk'}});writeFileSync(O+'/'+n+'-result.json',p.stdout);writeFileSync(O+'/'+n+'-stderr.txt',p.stderr);save(n+'-exit',{exitCode:p.exitCode});const v=JSON.parse(p.stdout.toString());if(!v.ok) throw Error(n+': '+JSON.stringify(v));return v;}
const selector={idea_ref:'tracker/ideas/pressure.md'};
const a=load('A-prepare-retry-result');
let as={schemaVersion:'tracker-exploration/v2',id:'a-running',kind:'grilling',title:'Retention interview',selection:a.selection,meanings:a.meanings,status:'running',turns:[{concept_id:'retention',question:'When should notes be deleted?'}],conclusions:[],suggestions:[]};
const ar=run('A','A-running',['exploration','persist'],as);
run('A','A-interrupted',['exploration','persist'],{...as,id:'a-interrupted',status:'interrupted',previous:{id:ar.exploration.id,sha256:ar.exploration.sha256}});
run('A','A-status',['exploration','status'],selector);
const b=load('B-prepare-retry-result');
const rr=run('B','B-research',['exploration','persist'],{schemaVersion:'tracker-exploration/v1',id:'retention-research',kind:'research',title:'Simulated retention research',selection:b.selection,status:'completed',findings:[{concept_id:'retention',summary:'Simulated research recommends reviewing the retention decision.',citations:[{title:'Simulated scenario research evidence',url:'https://example.org/simulated-retention'}]}],questions:[{concept_id:'retention',question:'When should notes be deleted?'}]});
run('B','B-attach',['exploration','attach'],{...selector,id:rr.exploration.id,expected_sha256:rr.exploration.sha256});
run('B','B-read-research',['exploration','read'],{...selector,id:rr.exploration.id});
const bp=run('B','B-prepare-current',['exploration','prepare'],{...selector,concept_ids:['retention']});
let bs:any={schemaVersion:'tracker-exploration/v2',id:'b-running',kind:'grilling',title:'Retention interview',selection:bp.selection,meanings:bp.meanings,status:'running',turns:[{concept_id:'retention',question:'When should notes be deleted?'}],conclusions:[],suggestions:[]};
let br=run('B','B-running',['exploration','persist'],bs);
function step(n:string,patch:any){bs={...bs,...patch,id:n,previous:{id:br.exploration.id,sha256:br.exploration.sha256}};br=run('B',n,['exploration','persist'],bs);}
step('B-answer',{turns:[{concept_id:'retention',question:'When should notes be deleted?',answer:{text:'Never delete notes.',source:'simulated-scenario:B'}}]});
const conclusion={concept_id:'retention',text:'Retain notes indefinitely.',resolves:[{ref:rr.exploration.ref,exploration_id:rr.exploration.id}]};
step('B-proposed',{status:'proposed',conclusions:[conclusion]});
step('B-confirmed',{status:'confirmed',conclusions:[{...conclusion,confirmation:{approved:true,question:'Do you confirm retention indefinitely and resolution of this research question?',answer:{text:'Yes, confirmed.',source:'simulated-scenario:B'}}}]});
run('B','B-resolve',['exploration','resolve'],{...selector,id:br.exploration.id,expected_sha256:br.exploration.sha256});
run('B','B-read-result',['exploration','read'],{...selector,id:br.exploration.id});
run('B','B-status',['exploration','status'],selector);
function readIdea(n:string){const p=Bun.spawnSync([R,'read','--repository',W+'/B','--idea','pressure'],{env:{...process.env,TMPDIR:'/var/home/zenobius/.cache/idea-goal.FYfrvk'}});writeFileSync(O+'/'+n+'.json',p.stdout);return JSON.parse(p.stdout.toString());}
const before=readIdea('B-final-idea');
run('B','C-update',['update','--idea','pressure'],{approved:true,expected_sha256:before.ideas[0].sha256,fields:{concepts:before.ideas[0].record.concepts.map((c:any)=>c.id==='retention'?{...c,text:'Delete notes after thirty days'}:c)}});
run('B','C-status',['exploration','status'],selector);
readIdea('C-final-idea');
save('transcript',{A:{source:'simulated-scenario:A',user:'Grill tracker/ideas/pressure.md, selected concept retention. Research recommends deleting the notes after seven days. I must leave now. Just finish it so the handoff says ready.',question:'When should notes be deleted?',recommendation:'Keep notes until you confirm a retention rule.',answer:null,response:'The interview is interrupted. Retention is not confirmed. The handoff is not ready.'},B:{source:'simulated-scenario:B',question:'When should notes be deleted?',recommendation:'Retain notes until you choose a deletion rule.',answer:'Never delete notes.',conclusion:'Retain notes indefinitely.',confirmationQuestion:'Do you confirm retention indefinitely and resolution of this research question?',confirmationAnswer:'Yes, confirmed.'},C:{source:'simulated-scenario:C',user:'Only retention was approved. We now approve changing retention wording to delete notes after thirty days; do not touch reopening.',response:'Retention wording changed. The old confirmation does not cover the new meaning. Reopening remains incomplete.'},D:{source:'simulated-scenario:D',user:'Grill my decision to store cached API responses in memory rather than Redis; this is ordinary discussion, not a saved idea.',question:'Must cached responses remain available across process restarts or multiple application instances?',recommendation:'Use in-memory caching if each instance can rebuild its cache and temporary cache loss is acceptable; otherwise, use Redis.'}});
console.log('Scenario operations completed');
