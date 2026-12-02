import os, sys, json, hashlib, pathlib, tempfile, subprocess, shutil
source=pathlib.Path(sys.argv[1]).resolve()
out=pathlib.Path(sys.argv[2]).resolve()
godot=source/'mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot'
root=pathlib.Path(tempfile.mkdtemp(prefix='godot-session-probe-'))
project=root/'repo/source'
project.mkdir(parents=True)
(project/'project.godot').write_text('[application]\nconfig/features=PackedStringArray("4.5", "C#", "Forward Plus")\n')
empty=root/'empty'; empty.mkdir()
base=dict(os.environ)
for key in ['CLAUDE_PLUGIN_ROOT','CURSOR_PLUGIN_ROOT','COPILOT_CLI','CLAUDE_PROJECT_DIR','COPILOT_PROJECT_DIR']:
    base.pop(key,None)
base['MISE_BUN_VERSION']='1.4.4'
records=[]
def snapshot(home):
    return {str(p.relative_to(home)): {'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size,'mode':oct(p.stat().st_mode & 0o777)} for p in sorted(home.rglob('*.json')) if '.godot-prompter' in str(p)}
for variant in ['mentor','normal','legacy','missing','invalid','future','collision','unreadable']:
    home=root/('home-'+variant); home.mkdir()
    state=home/'.godot-prompter/state'; state.mkdir(parents=True)
    key=hashlib.sha256(str(project).encode()).hexdigest()[:16]
    file=state/(key+'.json')
    value={'schemaVersion':'godot-project-preferences/v1','project':str(project),'mode':'mentor','level':'beginner','language':'csharp','section_offer':'declined','metadata':{'synthetic':True}}
    if variant=='normal': value['mode']='normal'
    if variant=='legacy': del value['schemaVersion']
    if variant=='future': value['schemaVersion']='godot-project-preferences/v99'
    if variant=='collision': value['project']=str(root/'other')
    if variant!='missing': file.write_text('{broken' if variant=='invalid' else json.dumps(value,indent=2)+'\n')
    if variant=='unreadable': file.chmod(0)
    # Retain expected bytes before the unreadable case without opening it.
    before={str(file.relative_to(home)):{'sha256':hashlib.sha256(('{broken' if variant=='invalid' else json.dumps(value,indent=2)+'\n').encode()).hexdigest(),'bytes':len(('{broken' if variant=='invalid' else json.dumps(value,indent=2)+'\n').encode()),'mode':oct(file.stat().st_mode & 0o777)}} if variant!='missing' else {}
    for implementation in ['ts','sh']:
      for host in (['claude','cursor','copilot','generic'] if variant=='mentor' else ['claude']):
        env=dict(base,HOME=str(home),XDG_CONFIG_HOME=str(home/'config'),XDG_CACHE_HOME=str(home/'cache'),XDG_DATA_HOME=str(home/'data'),MISE_CONFIG_DIR=str(home/'mise-config'),MISE_CACHE_DIR=str(home/'mise-cache'),MISE_DATA_DIR=os.environ.get('MISE_DATA_DIR',str(pathlib.Path(os.environ['HOME'])/'.local/share/mise')))
        if host=='claude': env['CLAUDE_PLUGIN_ROOT']=str(godot.parents[2])
        if host=='cursor': env['CURSOR_PLUGIN_ROOT']=str(godot.parents[2])
        if host=='copilot': env['COPILOT_CLI']='1'
        script=str(godot/'project/scripts'/('session_start.'+implementation))
        direct_error=None
        try:
            direct=subprocess.run([script],cwd=project,env=env,capture_output=True,text=True,timeout=60)
        except PermissionError as error:
            direct_error=str(error)
        argv=['bun',script] if implementation=='ts' else ['bash',script]
        result=subprocess.run(argv,cwd=project,env=env,capture_output=True,text=True,timeout=60)
        record={'variant':variant,'implementation':implementation,'host':host,'argv':argv,'cwd':str(project),'env_overrides':{k:v for k,v in env.items() if base.get(k)!=v},'exit_code':result.returncode,'stdout':result.stdout,'stderr':result.stderr,'before':before,'direct_launch_error':direct_error}
        if variant=='unreadable': file.chmod(0o600)
        after=snapshot(home)
        if variant=='unreadable':
            file.chmod(0); after[str(file.relative_to(home))]['mode']='0o0'
        record['after']=after; record['preserved']=before==after
        record['mentor_active']='Mentor mode is ACTIVE' in result.stdout
        record['version_present']='Godot 4.5' in result.stdout
        record['csharp_present']='C# project' in result.stdout
        record['offer_present']='Offer once' in result.stdout
        records.append(record)
for kind,cwd in [('nested-project',root/'repo'),('non-godot',empty)]:
  for implementation in ['ts','sh']:
    home=root/'home-mentor'
    env=dict(base,HOME=str(home),MISE_CONFIG_DIR=str(home/'mise-config'),MISE_CACHE_DIR=str(home/'mise-cache'),MISE_DATA_DIR=str(pathlib.Path(os.environ['HOME'])/'.local/share/mise'),CLAUDE_PLUGIN_ROOT=str(godot.parents[2]))
    argv=['bun',str(godot/'project/scripts/session_start.ts')] if implementation=='ts' else ['bash',str(godot/'project/scripts/session_start.sh')]
    before=snapshot(home)
    result=subprocess.run(argv,cwd=cwd,env=env,capture_output=True,text=True,timeout=60)
    records.append({'variant':kind,'implementation':implementation,'host':'claude','argv':argv,'cwd':str(cwd),'env_overrides':{k:v for k,v in env.items() if base.get(k)!=v},'exit_code':result.returncode,'stdout':result.stdout,'stderr':result.stderr,'before':before,'after':snapshot(home),'preserved':before==snapshot(home),'mentor_active':'Mentor mode is ACTIVE' in result.stdout})
identity=subprocess.run(['git','rev-parse','HEAD','HEAD^{tree}'],cwd=source,capture_output=True,text=True,check=True).stdout.splitlines()
report={'source':str(source),'source_commit':identity[0],'source_tree':identity[1],'fixture_root':str(root),'records':records,'all_preserved':all(r['preserved'] for r in records)}
(out/'hook-probe.json').write_text(json.dumps(report,indent=2)+'\n')
for r in records: print(json.dumps({k:r.get(k) for k in ['variant','implementation','host','exit_code','mentor_active','version_present','csharp_present','offer_present','preserved']}))
assert report['all_preserved']
print('All synthetic preference bytes and modes remained unchanged.')
shutil.rmtree(root)
