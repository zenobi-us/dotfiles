import concurrent.futures
import gzip
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from collections import Counter

PUB = Path('/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles')
SRC = Path('/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-18-manifest-coverage')
INST = Path('/home/zenobius/.omp/agent/bundles')
B = Path('mise/conf.d/devtools-agent/bundles')
WF = PUB / 'workflows/skill-contract-manifests-18-manifest-coverage'
EV = WF / 'artifacts/evidence/start-result-a08e5aeb-cd3e-4105-933b-ad29ab267491'
OLD = WF / 'artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8'
ROUTER = INST / 'agent-core/skills/skill-contracts/scripts/router.ts'
OWNER_COMMIT = 'e0975399d43bf2f2098fc250fe4383bab9e674e3'
PIXEL = 'creator/skills/pixelcore'
ROOTS = {'source': SRC / B, 'base_checkout': PUB / B, 'installed': INST}
EXPECTED = {'assessment.json': '8df7fcb090ace41b524fb1697e2ce3fe97ace9b255903fe0a7cbbc04fdc6c7cd', 'cli-output.jsonl.gz': '9caee74caf079b25802c502f3cad67ec2e69f12cdd783dcebd5e311092d9408a', 'validation.json': 'd7363777fc1efb064e55415d47c15c12ff3ed2484c0c95414223b1dd29898a08'}

def obj(p):
    return json.loads(p.read_bytes())

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else None

def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], text=True).strip()

def put(name, value):
    with (EV / name).open('x') as stream:
        json.dump(value, stream, indent=2)
        stream.write('\n')

assert all(digest(OLD / name) == value for name, value in EXPECTED.items())
source_commit = git(SRC, 'rev-parse', 'HEAD')
source_tree = git(SRC, 'rev-parse', 'HEAD^{tree}')
base_commit = git(PUB, 'rev-parse', 'HEAD')
base_tree = git(PUB, 'rev-parse', 'HEAD^{tree}')
owner_files = []
for rel in ['contracts.json', 'references/plan-v1.md']:
    path = B / PIXEL / rel
    reviewed = subprocess.check_output(['git', '-C', str(PUB), 'show', f'{OWNER_COMMIT}:{path}'])
    actual = (SRC / path).read_bytes()
    assert actual == reviewed, f'Owner bytes differ: {rel}'
    owner_files.append({'path': str(path), 'owner_commit': OWNER_COMMIT, 'sha256': hashlib.sha256(actual).hexdigest(), 'bytes': len(actual)})

prior = {r['skill']: r for r in obj(OLD / 'validation.json')['checks'] if r['surface'] == 'source'}
with gzip.open(OLD / 'cli-output.jsonl.gz', 'rt') as stream:
    old_logs = {r['skill']: r for r in map(json.loads, stream) if r['surface'] == 'source'}
entrypoints = []
skills = {}
fingerprints = {}
for surface, root in ROOTS.items():
    if surface == 'installed':
        bundles = sorted(p.parent for p in root.glob('*/extension.json'))
    else:
        market = root / '.claude-plugin/marketplace.json'
        fingerprints[str(market)] = digest(market)
        bundles = [root / p['source'] for p in obj(market)['plugins']]
    hosts = {}
    for bundle in bundles:
        for config_name, keys in [('extension.json', ['skills']), ('package.json', ['pi', 'skills']), ('.claude-plugin/plugin.json', ['skills'])]:
            config = bundle / config_name
            fingerprints[str(config)] = digest(config)
            declared = obj(config)
            for key in keys:
                declared = declared.get(key, {})
            found = set()
            missing_roots = []
            for rel in declared:
                directory = bundle / rel
                if not directory.is_dir():
                    missing_roots.append(str(directory))
                    continue
                for d, dirs, files in os.walk(directory):
                    dirs[:] = [v for v in dirs if not v.startswith('.') and v != 'node_modules']
                    if 'SKILL.md' in files:
                        found.add(str(Path(d).relative_to(root)))
            hosts.setdefault(config_name, set()).update(found)
            entrypoints.append({'surface': surface, 'path': str(config), 'sha256': digest(config), 'declared_roots': list(declared), 'missing_declared_roots': missing_roots, 'skills': sorted(found)})
    skills[surface] = sorted(set().union(*hosts.values()))
    for skill in skills[surface]:
        fingerprints[str(root / skill / 'contracts.json')] = digest(root / skill / 'contracts.json')
assert set(skills['source']) == set(prior)
assert all(set(v) == set(skills['source']) for v in skills.values())

def local_dependencies(result):
    values = list(result['definitions'].values()) + result['procedures']
    for value in values:
        if value['reference'].startswith('file:'):
            path = Path(value['path'])
            assert path.read_bytes() == value['content'].encode(), f'Changed local definition: {path}'
            fingerprints[str(path)] = digest(path)

for skill in skills['source']:
    if skill == PIXEL:
        continue
    check = prior[skill]
    path = ROOTS['source'] / skill / 'contracts.json'
    assert digest(path) == check['manifest_sha256_before'] == check['manifest_sha256_after']
    result = json.loads(old_logs[skill]['stdout'])
    assert obj(path) == result['manifest']
    local_dependencies(result)
    assert check['exit_code'] == 0

records = []
with tempfile.TemporaryDirectory(prefix='coverage-validation-') as temp:
    def check(item):
        surface, skill = item
        folder = ROOTS[surface] / skill
        path = folder / 'contracts.json'
        before = digest(path)
        argv = [str(ROUTER), 'validate', '--skill', str(folder)]
        if surface == 'source' and skill != PIXEL:
            return {'surface': surface, 'skill': skill, 'status': 'valid', 'exit_code': 0, 'method': 'checksum-bound-retained-public-command', 'manifest_sha256': before, 'retained_argv': prior[skill]['argv'], 'retained_cwd': prior[skill]['cwd'], 'evidence_ref': str((OLD / 'cli-output.jsonl.gz').relative_to(PUB))}, None
        run = subprocess.run(argv, cwd=temp, capture_output=True, text=True)
        assert digest(path) == before
        status = 'valid' if run.returncode == 0 else ('missing' if before is None else 'invalid_or_unresolved')
        if status == 'valid':
            result = json.loads(run.stdout)
            assert obj(path) == result['manifest']
            local_dependencies(result)
        elif status == 'missing':
            assert not run.stdout and 'Cannot read contracts.json' in run.stderr
        else:
            raise AssertionError(f'{surface}/{skill}: {run.stderr}')
        row = {'surface': surface, 'skill': skill, 'status': status, 'exit_code': run.returncode, 'method': 'executed', 'argv': argv, 'cwd': temp, 'manifest_sha256': before}
        return row, {'surface': surface, 'skill': skill, 'stdout': run.stdout, 'stderr': run.stderr}
    with concurrent.futures.ThreadPoolExecutor(6) as pool, gzip.open(EV / 'public-cli.jsonl.gz', 'xt') as logs:
        entries = [(surface, skill) for surface, rows in skills.items() for skill in rows]
        for record, log in pool.map(check, entries):
            records.append(record)
            if log:
                logs.write(json.dumps(log) + '\n')
    resolve_argv = [str(ROUTER), 'resolve', '--skill', str(ROOTS['source'] / PIXEL), '--contract', 'pixelcore-plan/v1']
    resolved = subprocess.run(resolve_argv, cwd=temp, capture_output=True, text=True)
    assert resolved.returncode == 0, resolved.stderr
    assert json.loads(resolved.stdout)['content'].encode() == (ROOTS['source'] / PIXEL / 'references/plan-v1.md').read_bytes()
    put('pixelcore-resolution.json', json.loads(resolved.stdout))
    resolution_check = {'argv': resolve_argv, 'cwd': temp, 'exit_code': resolved.returncode}

assert all(digest(Path(path)) == value for path, value in fingerprints.items()), 'Read-only commands changed an input'
assert git(SRC, 'rev-parse', 'HEAD') == source_commit
assert git(PUB, 'rev-parse', 'HEAD') == base_commit
counts = {surface: dict(Counter(r['status'] for r in records if r['surface'] == surface)) for surface in ROOTS}
put('coverage.json', {'source_commit': source_commit, 'source_tree': source_tree, 'canonical_base_commit': base_commit, 'canonical_base_tree': base_tree, 'counts': counts, 'entrypoints': entrypoints, 'skills': skills, 'checks': records, 'owner_files': owner_files, 'resolution_check': resolution_check, 'retained_evidence': {'ref': str(OLD.relative_to(PUB)), 'sha256': EXPECTED}, 'read_only_input_hashes': fingerprints, 'validator_hashes': {str(path): digest(path) for path in [ROUTER, ROUTER.with_name('contracts.ts')]}, 'source_manifest_coverage_complete': counts['source'] == {'valid': len(skills['source'])}, 'deployed_manifest_coverage_complete': all(v == {'valid': len(skills[surface])} for surface, v in counts.items()), 'semantic_support_qualification': 'Manifest presence and reference resolution only. Retained per-skill semantic limitations are not cleared by structural validation.'})
print(json.dumps({'source_commit': source_commit, 'source_tree': source_tree, 'counts': counts, 'methods': dict(Counter(r['method'] for r in records)), 'owner_files_match_reviewed_commit': True, 'read_only_input_hashes_unchanged': len(fingerprints)}, indent=2))
