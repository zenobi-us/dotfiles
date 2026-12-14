import {writeFile} from 'node:fs/promises';
const base=import.meta.dir;
const spec=await Bun.file(base+'/check-specs.json').json();
const results:any[]=[]; let next=0;
await Promise.all(Array.from({length:3},async()=>{while(next<spec.checks.length){const [name,argv]=spec.checks[next++]; const started=new Date().toISOString(); const child=Bun.spawn(argv,{cwd:spec.cwd,stdout:'pipe',stderr:'pipe'}); const [stdout,stderr,exit_code]=await Promise.all([new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited]);const log=base+'/final-'+name+'.log'; await writeFile(log,stdout+stderr);const result={name,argv,cwd:spec.cwd,exit_code,source_commit:spec.source_commit,source_tree:spec.source_tree,started,ended:new Date().toISOString(),log};results.push(result);await writeFile(base+'/validation-results.json',JSON.stringify(results,null,2));console.log(name+' exit='+exit_code);if(exit_code)console.log(stdout+stderr);}}));
process.exitCode=results.some(r=>r.exit_code!==0)?1:0;
