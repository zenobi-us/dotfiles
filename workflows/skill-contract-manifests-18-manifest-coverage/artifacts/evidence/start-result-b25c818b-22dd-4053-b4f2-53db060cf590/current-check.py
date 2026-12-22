import concurrent.futures, gzip, hashlib, json, os, subprocess
from collections import Counter
from pathlib import Path

def obj(p): return json.loads(p.read_bytes())
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else None
def git(cwd,*args): return subprocess.check_output(['git','-C',str(cwd),*args],text=True).strip()
def put(p,x):
    with p.open('x') as f: json.dump(x,f,indent=2); f.write('\n')

src,pub,installed,ev,old,router=(Path(os.environ[k]) for k in ('SRC','PUB','INST','EV','OLD','OWNER'))
b=os.environ['B']; web=os.environ['WEB']; tmp=Path(os.environ['TMP']); wd=str(tmp)
expected={'assessment.json':'8df7fcb090ace41b524fb1697e2ce3fe97ace9b255903fe0a7cbbc04fdc6c7cd','cli-output.jsonl.gz':'9caee74caf079b25802c502f3cad67ec2e69f12cdd783dcebd5e311092d9408a','validation.json':'d7363777fc1efb064e55415d47c15c12ff3ed2484c0c95414223b1dd29898a08'}
assert all(digest(old/f)==v for f,v in expected.items())
prev=obj(old/'assessment.json'); source=git(src,'rev-parse','HEAD'); tree=git(src,'rev-parse','HEAD^{tree}'); base=git(pub,'rev-parse','HEAD'); bt=git(pub,'rev-parse','HEAD^{tree}'); assert (source,tree)==tuple(prev['summary'][k] for k in ('source_commit','source_tree')); assert not git(src,'status','--porcelain'); assert git(pub,'rev-parse','master')==base
roots={'source':src/b,'base_checkout':pub/b,'installed':installed}; entries=[]; bundle_rows=[]
for surface,root in roots.items():
    if surface=='installed': bundles=sorted(p.parent for p in root.glob('*/extension.json'))
    else: bundles=[root/p['source'] for p in obj(root/'.claude-plugin/marketplace.json')['plugins']]
    seen=set()
    for bundle in bundles:
        for name,fields in [('extension.json',['skills']),('package.json',['pi','skills']),('.claude-plugin/plugin.json',['skills'])]:
            conf=bundle/name; data=obj(conf)
            for key in fields: data=data.get(key,{})
            if not data: bundle_rows.append(dict(surface=surface,entry=str(conf),sha256=digest(conf),root=None,exists=None))
            for rel in data:
                p=bundle/rel; bundle_rows.append(dict(surface=surface,entry=str(conf),sha256=digest(conf),root=str(p),exists=p.is_dir()))
                for d,dirs,files in os.walk(p):
                    dirs[:]=[s for s in dirs if not s.startswith('.') and s!='node_modules'];
                    if 'SKILL.md' in files: seen.add(str(Path(d).relative_to(root)))
    entries.extend((surface,s) for s in sorted(seen))
prior={r['skill']:r for r in obj(old/'validation.json')['checks'] if r['surface']=='source'}; assert set(prior)=={s for sf,s in entries if sf=='source'}
# Reuse checks only on the identical clean Git tree and unchanged per-entry manifest bytes.
# Refresh Pixelcore rejection on all three surfaces. Validate all current installed and base roots.
def check(item):
    sf,skill=item; folder=roots[sf]/skill; p=folder/'contracts.json'; before=digest(p); argv=[str(router),'validate','--skill',str(folder)]
    if sf=='source' and skill.split('/')[-1]!='pixelcore':
        r=prior[skill]; assert before==r['manifest_sha256_after']==r['manifest_sha256_before']; return dict(surface=sf,skill=skill,status=r['status'],manifest_sha256=before,method='retained',exit_code=r['exit_code']),None
    cmd=subprocess.run(argv,cwd=wd,capture_output=True); assert before==digest(p); status='valid' if cmd.returncode==0 else ('missing' if before is None else 'invalid_or_unresolved')
    row=dict(surface=sf,skill=skill,status=status,manifest_sha256=before,method='executed',exit_code=cmd.returncode,argv=argv,cwd=wd)
    if status=='valid': assert obj(p)==json.loads(cmd.stdout)['manifest']
    if status=='missing': assert not cmd.stdout and b'Cannot read contracts.json' in cmd.stderr,cmd.stderr
    return row,dict(surface=sf,skill=skill,stdout=cmd.stdout.decode(),stderr=cmd.stderr.decode())
counts={}; rows=[]
with concurrent.futures.ThreadPoolExecutor(6) as pool,gzip.open(ev/'current-cli.jsonl.gz','xt') as logs:
    for row,log in pool.map(check,entries):
        rows.append(row)
        if log: logs.write(json.dumps(log)+'\n')
for sf in roots: counts[sf]=dict(Counter(r['status'] for r in rows if r['surface']==sf))
assert not git(src,'status','--porcelain'); assert git(src,'rev-parse','HEAD')==source and git(pub,'rev-parse','HEAD')==base
out=dict(source_commit=source,source_tree=tree,base_commit=base,base_tree=bt,base_checkout_dirty_bundle_paths=git(pub,'status','--porcelain','--',b).splitlines(),prior_ref=str(old.relative_to(pub)),prior_hashes=expected,counts=counts,methods=dict(Counter(r['method'] for r in rows)),entrypoints=bundle_rows,checks=rows,full_coverage=False)
put(ev/'coverage.json',out); print(json.dumps({k:out[k] for k in ('counts','methods','base_checkout_dirty_bundle_paths')},indent=2))
