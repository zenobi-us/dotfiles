import subprocess, json, hashlib, shutil
from pathlib import Path
source=Path('/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-28-continuity-records')
root=source/"mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper"
evidence=Path(__file__).parent
fixtures=evidence/"fixtures"
fixtures.mkdir()
checks=[]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def run(argv,cwd,expected=0):
 p=subprocess.run(argv,cwd=cwd,capture_output=True,text=True)
 checks.append(dict(argv=list(map(str,argv)),cwd=str(cwd),exit_code=p.returncode,expected=expected,stdout=p.stdout,stderr=p.stderr))
 assert p.returncode==expected,(argv,p.stdout,p.stderr)
 return p
cli=["mise","exec","--","bun",str(root/"scripts/router.ts")]
shared=["mise","exec","--","bun",str(source/"mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts")]
try:
 run(shared+["validate","--skill",str(root)],source)
 for name in ["continuity-review/v1","promise-reveal-record/v1","continuity-approved-change/v1"]:
  run(shared+["resolve","--skill",str(root),"--contract",name],source)
 for name in ["story.md","review.json","promise.json"]:shutil.copyfile(root/"examples"/name,fixtures/name)
 original=(fixtures/"story.md").read_bytes()
 run(cli+["record","review.json","recorded-review.json"],fixtures)
 run(cli+["record","promise.json","recorded-promise.json"],fixtures)
 assert (fixtures/"story.md").read_bytes()==original
 prior=(fixtures/"recorded-review.json").read_bytes()
 shutil.copyfile(fixtures/"story.md",fixtures/"before.md")
 # Separate explicit fixture story-owner approval: change only the scene type, not dates or prose elsewhere.
 shutil.copyfile(root/"examples/after.md",fixtures/"story.md")
 change=json.loads((root/"examples/approved-change.json").read_text())
 change["review"]={"path":"recorded-review.json","sha256":sha(fixtures/"recorded-review.json")}
 change["changes"]=[{"before":{"path":"before.md","sha256":sha(fixtures/"before.md")},"after":{"path":"story.md","sha256":sha(fixtures/"story.md")}}]
 (fixtures/"change.json").write_text(json.dumps(change,indent=2)+"\n")
 run(cli+["record-change","change.json","refused.json"],fixtures,1)
 run(cli+["record-change","change.json","refused.json","--authority","Wrong owner","--decision",change["decision"]],fixtures,1)
 assert not (fixtures/"refused.json").exists()
 run(cli+["record-change","change.json","recorded-change.json","--authority",change["authority"],"--decision",change["decision"]],fixtures)
 for path in ["recorded-review.json","recorded-promise.json","recorded-change.json"]:
  before=(fixtures/path).read_bytes();read=run(cli+["read",path],fixtures);assert read.stdout.encode()==before;assert (fixtures/path).read_bytes()==before
 for op in ["upgrade","convert"]:run(cli+[op,"recorded-review.json"],fixtures,1)
 assert (fixtures/"recorded-review.json").read_bytes()==prior
 assert json.loads(prior)["verdict"]=="FAIL"
 after=(fixtures/"story.md").read_bytes()
 for kind,patch in [("unknown",{"schemaVersion":"continuity-review/v99"}),("reserved",{"contract":"continuity-review/v1"}),("malformed",{"schemaVersion":None})]:
  bad={**json.loads(prior),**patch};path=fixtures/(kind+".json");path.write_text(json.dumps(bad));before=path.read_bytes()
  run(cli+["read",path.name],fixtures,1);run(cli+["record",path.name,"rejected-output.json"],fixtures,1);assert path.read_bytes()==before;assert not (fixtures/"rejected-output.json").exists()
 run(cli+["read","before.md"],fixtures,1)
 run(cli+["record","recorded-review.json","recorded-review.json"],fixtures,1)
 stale={**change,"review":{**change["review"],"sha256":"0"*64}}
 (fixtures/"stale.json").write_text(json.dumps(stale))
 run(cli+["record-change","stale.json","rejected-output.json","--authority",change["authority"],"--decision",change["decision"]],fixtures,1)
 assert not (fixtures/"rejected-output.json").exists()
 assert (fixtures/"recorded-review.json").read_bytes()==prior
 assert (fixtures/"before.md").read_bytes()==original
 assert (fixtures/"story.md").read_bytes()==after
 run(["mise","exec","--","bun","test",str(root/"scripts/records.test.ts")],source)
 print(json.dumps({"status":"passed","commands":len(checks),"before":sha(fixtures/"before.md"),"after":sha(fixtures/"story.md"),"priorVerdict":"FAIL","sourceBytesPreservedOnSuggestion":True,"refusedWritesPreservedBytes":True},indent=2))
finally:
 (evidence/"checks.json").write_text(json.dumps(checks,indent=2)+"\n")
