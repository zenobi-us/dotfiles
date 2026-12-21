import concurrent.futures, gzip, hashlib, json, os, pathlib, subprocess
from collections import Counter
P = pathlib.Path
installed = P(os.environ['I']); source = P.cwd() / os.environ['B']; evidence = P(os.environ['R']) / os.environ['E']; temp = os.environ['D']
def jsonfile(path): return json.loads(path.read_bytes())
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
plugins = jsonfile(P(os.environ['R']) / os.environ['B'] / '.claude-plugin/marketplace.json')['plugins']
roots = []; skills = {'installed':set(), 'source':set()}
for surface, base in [('installed', installed), ('source', source)]:
    for bundle in plugins:
        root = base / bundle['source']; assert root.is_dir(), root
        for decl, key in [('extension.json', ('skills',)), ('package.json', ('pi','skills')), ('.claude-plugin/plugin.json',('skills',))]:
            obj = jsonfile(root / decl)
            for k in key: obj = obj.get(k, {})
            for rel in obj:
                folder = root / rel
                roots.append(dict(surface=surface, bundle=bundle['name'], declaration=decl, root=rel, exists=folder.is_dir()))
                if not folder.is_dir(): continue
                for d,subdirs,files in os.walk(folder):
                    subdirs[:] = [s for s in subdirs if not s.startswith('.') and s != 'node_modules']
                    if 'SKILL.md' in files: skills[surface].add(str(P(d).relative_to(base)))
router = installed / 'agent-core/skills/skill-contracts/scripts/router.ts'
def validate(rel):
    path=installed/rel; manifest=path/'contracts.json'; before=digest(manifest)
    argv=[str(router),'validate','--skill',str(path)]
    r=subprocess.run(argv,cwd=temp,capture_output=True)
    result='valid' if not r.returncode else ('invalid' if before else 'missing')
    assert digest(manifest)==before, rel
    record=dict(skill=rel,argv=argv,cwd=temp,exit_code=r.returncode,result=result,manifest_sha256=before,stdout_sha256=hashlib.sha256(r.stdout).hexdigest(),stderr=r.stderr.decode(),source_manifest_sha256=digest(source/rel/'contracts.json'))
    return record,dict(skill=rel,stdout=r.stdout.decode(),stderr=r.stderr.decode())
with concurrent.futures.ThreadPoolExecutor(5) as ex: checks=list(ex.map(validate,sorted(skills['installed'])))
records=[r for r,_ in checks]; summary=dict(Counter(r['result'] for r in records)); summary.update(installed_skills=len(records),source_skills=len(skills['source']),source_only=sorted(skills['source']-skills['installed']),installed_only=sorted(skills['installed']-skills['source']),installed_manifests_unchanged=True,full_coverage=False)
with gzip.open(evidence/'installed-cli-output.json.gz','xt') as out: json.dump([o for _,o in checks],out)
with (evidence/'installed-validation.json').open('x') as out: json.dump(dict(summary=summary,roots=roots,checks=records),out,indent=2)
print(json.dumps(summary,indent=2))
