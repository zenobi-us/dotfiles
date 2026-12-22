import concurrent.futures, gzip, hashlib, json, os, subprocess, sys, tempfile
from collections import Counter
from pathlib import Path

source, installed, evidence = map(Path, sys.argv[1:])
router = installed / 'agent-core/skills/skill-contracts/scripts/router.ts'
cwd = Path(__file__).parent

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None

def dump(name, obj):
    with (evidence/name).open('x') as out:
        json.dump(obj, out, indent=2); out.write('\n')

roots=[]
work=[]
for surface, base in [('source', source), ('installed', installed)]:
    inventory=set()
    market=base/'.claude-plugin/marketplace.json'
    if not market.exists(): market=source/'.claude-plugin/marketplace.json'
    for plugin in json.loads(market.read_bytes())['plugins']:
        bundle=base/plugin['source']
        for file, fields in [('extension.json',['skills']),('package.json',['pi','skills']),('.claude-plugin/plugin.json',['skills'])]:
            obj=json.loads((bundle/file).read_bytes())
            for field in fields: obj=obj.get(field,{})
            for rel in obj:
                parent=bundle/rel
                roots.append(dict(surface=surface,market=str(market),bundle=str(bundle),entry=file,skill_root=rel,exists=parent.is_dir()))
                for directory, dirs, files in os.walk(parent):
                    dirs[:]=[d for d in dirs if not d.startswith('.') and d!='node_modules']
                    if 'SKILL.md' in files: inventory.add(str(Path(directory).relative_to(base)))
    work.extend((surface,base,skill) for skill in sorted(inventory))

def validate(item):
    surface,base,skill=item; folder=base/skill; manifest=folder/'contracts.json'; before=digest(manifest)
    argv=[str(router),'validate','--skill',str(folder)]
    proc=subprocess.run(argv,cwd=cwd,capture_output=True)
    after=digest(manifest); assert before==after, str(folder)
    status='valid' if proc.returncode==0 else ('unresolved' if before is not None else 'missing')
    stdout=proc.stdout.decode(); stderr=proc.stderr.decode(); summary=dict(surface=surface,skill=skill,argv=argv,cwd=str(cwd),exit_code=proc.returncode,status=status,manifest_sha256_before=before,manifest_sha256_after=after,stderr=stderr)
    if status=='valid':
        m=json.loads(stdout)['manifest']; assert m==json.loads(manifest.read_bytes())
        summary.update(produces=m['produces'],accepts=m['accepts'])
    logfile=cwd/(surface+'--'+skill.replace('/','--')+'.gz')
    with gzip.open(logfile,'xt',compresslevel=2) as f: f.write(json.dumps(dict(surface=surface,skill=skill,stdout=stdout,stderr=stderr))+'\n')
    return summary,logfile

work.sort(key=lambda t:(not t[2].endswith('firefox-devtools'),t[2],t[0]))
with concurrent.futures.ThreadPoolExecutor(9) as pool: rows=list(pool.map(validate,work))
with (evidence/'cli-output.jsonl.gz').open('xb') as dst:
    for _,path in rows:
        with path.open('rb') as src:
            import shutil
            shutil.copyfileobj(src,dst)
        path.unlink()
checks=[s for s,_ in rows]; counts={k:dict(Counter(i['status'] for i in checks if i['surface']==k)) for k in ['source','installed']}
dump('validation.json',dict(roots=roots,checks=checks,counts=counts));print(json.dumps(counts,indent=2))
