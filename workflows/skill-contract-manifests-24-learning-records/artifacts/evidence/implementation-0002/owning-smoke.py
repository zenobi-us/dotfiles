import hashlib, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

source=Path(sys.argv[1]).resolve()
log_path=Path(sys.argv[2])
cli=source/'mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts'
skill=cli.parent.parent
shared=Path('/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts')
work=Path(tempfile.mkdtemp(prefix='teach-owning-smoke-'))
log=[]
count=0

def run(argv, expected=0):
 global count
 p=subprocess.run([str(x) for x in argv],cwd=source,capture_output=True,timeout=120)
 log.append(json.dumps({'argv':[str(x) for x in argv],'cwd':str(source),'exit_code':p.returncode,'stdout':p.stdout.decode(errors='replace'),'stderr':p.stderr.decode(errors='replace')},ensure_ascii=False))
 assert p.returncode==expected, f'Expected {expected}, got {p.returncode}: {argv}\n{p.stderr.decode(errors="replace")}'
 count+=1
 return p

def md_write(path,content):
 path.parent.mkdir(parents=True,exist_ok=True)
 p=subprocess.run(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','raw','--no-clobber','-o',str(path),'import "github.com/harehare/okf.mq" | .'],input=content.encode(),capture_output=True,cwd=source,timeout=60)
 assert p.returncode==0,p.stderr

def md_read(path):
 p=subprocess.run(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','json','import "github.com/harehare/okf.mq" | .',str(path)],capture_output=True,cwd=source,timeout=60)
 assert p.returncode==0,p.stderr
 return json.loads(p.stdout)

def snapshot(root):
 return {str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file()}

def request(name,value):
 path=work/(name+'.json'); path.write_text(json.dumps(value)); return path

def command(op,course,*args,expected=0):
 return run([cli,op,'--workspace',course,*args],expected)

bodies={
 'mission':'# Mission: Rust\n\n## Why\nShip one command.\n\n## Success looks like\n- Reviewed by my team.\n\n## Constraints\n- Thirty minutes; no community meetings.\n\n## Out of scope\n- Web services.\n',
 'resources':'# Rust Resources\n\n## Knowledge\n- [Rust book](https://doc.rust-lang.org/book/)\n  Use for: ownership and lifetimes.\n\n## Wisdom (Communities)\nLearner opted out of communities. Do not ask again.\n',
 'glossary':'# Rust Glossary\n\n## Terms\n**Ownership**:\nA value has one owner.\n_Avoid_: custody\n',
 'learning-record':'# Ownership transfers\n\nThe learner explained a move without hints. This unlocks borrowing.\n\n## Evidence\nThey corrected a misconception.\nStatus: active\n'}
paths={'mission':'MISSION.md','resources':'RESOURCES.md','glossary':'GLOSSARY.md','learning-record':'learning-records/0001-ownership.md'}
metadata='---\n# Keep this comment and ordering.\nlearner_choice: no-community\nunknown:\n  authored: "explanation: keep exact"\n  sequence: [second, first]\n---\n'
legacy={kind:(metadata if index%2 else '')+body for index,(kind,body) in enumerate(bodies.items())}

def stamp(text,kind):
 line=f'schemaVersion: teach-{kind}/v2\n'
 return text[:4]+line+text[4:] if text.startswith('---\n') else '---\n'+line+'---\n'+text

try:
 run([shared,'validate','--skill',skill])
 for kind in bodies:
  for version in [1,2]:run([shared,'resolve','--skill',skill,'--contract',f'teach-{kind}/v{version}'])
 # Create from both actually supported input generations, with exclusive destinations.
 for version in [1,2]:
  course=work/f'created-v{version}';course.mkdir()
  for kind in bodies:
   fixture=work/f'input-v{version}-{kind}.md'
   md_write(fixture,legacy[kind] if version==1 else stamp(legacy[kind],kind))
   before=fixture.read_bytes()
   args=['create',kind,'--workspace',course,'--from',fixture]
   if kind=='learning-record':args+=['--slug','ownership']
   run([cli,*args])
   assert fixture.read_bytes()==before
   persisted=md_read(course/paths[kind])
   assert persisted==(stamp(md_read(fixture),kind) if version==1 else md_read(fixture))
  before=snapshot(course);command('resume',course);assert snapshot(course)==before
  run([cli,'create','mission','--workspace',course,'--from',work/f'input-v{version}-mission.md'],1)
  assert snapshot(course)==before
  run([cli,'create','learning-record','--workspace',course,'--from',work/f'input-v{version}-learning-record.md','--slug','borrowing'])
  assert (course/'learning-records/0002-borrowing.md').is_file()
 # Resume historical records without stamping, then exercise real mutation for each generation.
 append=request('append',{'text':'Retain this authored explanation and learner choice.','confirmed':True})
 for version in [1,2]:
  course=work/f'updates-v{version}';course.mkdir()
  for kind in bodies:md_write(course/paths[kind],legacy[kind] if version==1 else stamp(legacy[kind],kind))
  (course/'asset.bin').write_bytes(bytes(range(256)))
  md_write(course/'NOTES.md','# Preferences\n\nNo meetings.\n')
  before=snapshot(course);command('resume',course);assert snapshot(course)==before
  asset=(course/'asset.bin').read_bytes();notes=(course/'NOTES.md').read_bytes()
  for kind in bodies:
   original=md_read(course/paths[kind]);expected=stamp(original,kind) if version==1 else original
   command('append',course,'--record',paths[kind],'--request',append)
   assert md_read(course/paths[kind])==expected+('\n' if expected.endswith('\n') else '\n\n')+'Retain this authored explanation and learner choice.'
  assert (course/'asset.bin').read_bytes()==asset and (course/'NOTES.md').read_bytes()==notes
  for kind,before_text,after_text in [('mission','Ship one command.','Ship two reviewed commands.'),('resources','Use for: ownership and lifetimes.','Use for: ownership, lifetimes, and borrowing.'),('glossary','A value has one owner.','A value has exactly one owner at a time.')]:
   req=request(f'revise-{version}-{kind}',{'before':before_text,'after':after_text,'confirmed':True})
   old=md_read(course/paths[kind]);command('revise',course,'--record',paths[kind],'--request',req)
   assert md_read(course/paths[kind])==old.replace(before_text,after_text)
  before=snapshot(course)
  command('revise',course,'--record',paths['learning-record'],'--request',request('erase-history',{'before':'They corrected a misconception.','after':'They already knew everything.'}),expected=1)
  assert snapshot(course)==before
  command('append',course,'--record','MISSION.md','--request',request('unconfirmed',{'text':'New mission.'}),expected=1)
  assert snapshot(course)==before
  command('revise',course,'--record','MISSION.md','--request',request('metadata-revision',{'before':'schemaVersion','after':'schema','confirmed':True}),expected=1)
  assert snapshot(course)==before
 # Refusals must not upgrade first and then reject the mutation.
 course=work/'refusals';course.mkdir()
 refusals={
  'future':'---\nschemaVersion: teach-mission/v999\n---\n'+bodies['mission'],
  'explicit-old':'---\nschemaVersion: teach-mission/v1\n---\n'+bodies['mission'],
  'null':'---\nschemaVersion: null\n---\n'+bodies['mission'],
  'schema':'---\nschema: teach-mission/v2\n---\n'+bodies['mission'],
  'duplicate':'---\nschemaVersion: teach-mission/v999\nschemaVersion: teach-mission/v2\n---\n'+bodies['mission'],
  'malformed':'---\nschemaVersion: [broken\n---\n'+bodies['mission'],
  'not-a-template':'# Mission: Rust\n\nA mission without required sections.\n',
  'ambiguous':'# Mission: Rust\n\n# Other title\n\n'+bodies['mission'],
  'overlapping-detectors':bodies['mission'].replace('# Mission: Rust','# Mission: Rust Resources')+'\n## Knowledge\nTrusted sources.\n\n## Wisdom (Communities)\nNo communities.\n',
  'immutable':'---\nimmutable: true\n---\n'+bodies['mission'],
  'empty-envelope':'---\n---\n'+bodies['mission'],
 }
 for name,text in refusals.items():
  case=course/name;case.mkdir();md_write(case/'MISSION.md',text)
  before=snapshot(case)
  command('append',case,'--record','MISSION.md','--request',append,expected=1)
  assert snapshot(case)==before,name
  command('resume',case,expected=0 if name in ['immutable','empty-envelope'] else 1)
  assert snapshot(case)==before,name
 # A valid legacy record with an invalid request must also remain unconverted.
 case=course/'invalid-request';case.mkdir();md_write(case/'MISSION.md',bodies['mission']);before=snapshot(case)
 command('append',case,'--record','MISSION.md','--request',request('unknown-request',{'text':'bad','confirmed':True,'discardUnknown':True}),expected=1)
 assert snapshot(case)==before
 command('append',case,'--record','MISSION.md','--request',request('invalid-destination',{'text':'# A second top-level title','confirmed':True}),expected=1)
 assert snapshot(case)==before
 # Bulk mixed outcomes: current no-op, each historical family upgraded, immutable byte equality.
 course=work/'bulk';course.mkdir()
 for kind in bodies:md_write(course/paths[kind],legacy[kind])
 md_write(course/'learning-records/0002-immutable.md','---\nimmutable: true\n---\n'+bodies['learning-record'])
 immutable=(course/'learning-records/0002-immutable.md').read_bytes()
 selection=request('selection',list(paths.values())+['learning-records/0002-immutable.md'])
 command('upgrade',course,'--artifacts',selection,expected=1)
 for kind in bodies:assert md_read(course/paths[kind])==stamp(legacy[kind],kind)
 assert (course/'learning-records/0002-immutable.md').read_bytes()==immutable
 current=request('current-selection',list(paths.values()));before=snapshot(course)
 command('upgrade',course,'--artifacts',current);assert snapshot(course)==before
 command('resume',course);assert snapshot(course)==before
 # CRLF and unknown frontmatter must survive the same owning upgrade path exactly.
 course=work/'crlf';course.mkdir();md_write(course/'MISSION.md',(metadata+bodies['mission']).replace('\n','\r\n'))
 before=md_read(course/'MISSION.md');command('upgrade',course,'--artifacts',request('crlf-selection',['MISSION.md']))
 expected=before[:5]+'schemaVersion: teach-mission/v2\r\n'+before[5:]
 assert md_read(course/'MISSION.md')==expected
 # Mixed line endings must keep authored metadata in frontmatter, not move it into prose.
 course=work/'mixed-newlines';course.mkdir();md_write(course/'MISSION.md',metadata+bodies['mission'].replace('\n','\r\n'))
 before=md_read(course/'MISSION.md');command('upgrade',course,'--artifacts',request('mixed-selection',['MISSION.md']))
 assert md_read(course/'MISSION.md')==before[:4]+'schemaVersion: teach-mission/v2\n'+before[4:]
 command('resume',course)
 # Rejected source encodings and file identities retain every byte.
 course=work/'file-refusals';course.mkdir()
 target=course/'original.bin';target.write_bytes(bodies['mission'].encode())
 for name in ['symlink','hardlink','invalid-utf8']:
  case=course/name;case.mkdir();artifact=case/'MISSION.md'
  if name=='symlink':artifact.symlink_to(target)
  elif name=='hardlink':os.link(target,artifact)
  else:artifact.write_bytes(b'\xff\xfe'+bodies['mission'].encode())
  before=snapshot(case)
  command('append',case,'--record','MISSION.md','--request',append,expected=1)
  assert snapshot(case)==before
 log.append(f'PASS: {count} actual public/owning CLI invocations; creation, read-only resume, current/historical mutation, revisions, refusals, bulk partial outcomes, numbering, opaque bytes and CRLF preservation.')
 print(log[-1])
finally:
 log_path.parent.mkdir(parents=True,exist_ok=True)
 log_path.write_text('\n'.join(log)+'\n')
 shutil.rmtree(work)
