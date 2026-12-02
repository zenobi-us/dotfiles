import json
import pathlib
import subprocess
import tempfile

repo = pathlib.Path.cwd()
cli = repo / 'mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts'
assert cli.is_file()
checks = []

def run(args, cwd, expected=0, content=None):
    result = subprocess.run([str(a) for a in args], cwd=cwd, input=content, capture_output=True, text=True)
    checks.append({'argv': [str(a) for a in args], 'exit_code': result.returncode})
    if result.returncode != expected:
        raise AssertionError(f'{args}: {result.returncode}\n{result.stdout}\n{result.stderr}')
    return result.stdout

def mq(cwd, query, content='', options=(), input_format='raw', output_format='raw'):
    return run(['mise', 'exec', '--', 'mq', '--no-lockfile', '--allow-http-import', '-I', input_format, '-F', output_format, *options, 'import "github.com/harehare/okf.mq" | ' + query], cwd, content=content)

def read_md(path, caller):
    return json.loads(mq(caller, 'read_file(' + json.dumps(str(path)) + ')', options=['--allow-read=' + str(path)], input_format='null', output_format='json'))

with tempfile.TemporaryDirectory(prefix='teach-integrated-') as root:
    root = pathlib.Path(root)
    caller = root / 'caller'
    caller.mkdir()
    course = root / 'course'
    course.mkdir()
    lock = caller / 'mq.lock'
    lock.write_bytes(b'caller lock must remain unchanged\n')
    fixtures = {
        'mission': ('MISSION.md', '# Mission: Rust\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n'),
        'resources': ('RESOURCES.md', '# Rust Resources\n\n## Knowledge\nTrusted sources.\n\n## Wisdom (Communities)\nNo communities.\n'),
        'glossary': ('GLOSSARY.md', '# Rust Glossary\n\n## Terms\nBorrow: temporary access.\n'),
        'learning-record': ('learning-records/0001-resources.md', '# Rust Resources\n\nI can explain borrowing without joining a community.\n'),
    }
    for kind, (record, body) in fixtures.items():
        template = root / (kind + '.md')
        mq(caller, '.', body, ['--no-clobber', '-o', str(template)])
        args = [cli, 'create', kind, '--workspace', course, '--from', template]
        if kind == 'learning-record':
            args += ['--slug', 'resources']
        run(args, caller)
        assert read_md(course / record, caller) == '---\nschemaVersion: teach-' + kind + '/v2\n---\n' + body
        assert read_md(template, caller) == body
    before_resume = {record: (course / record).read_bytes() for record, _ in fixtures.values()}
    run([cli, 'resume', '--workspace', course], caller)
    assert before_resume == {record: (course / record).read_bytes() for record, _ in fixtures.values()}
    learning = course / fixtures['learning-record'][0]
    original = read_md(learning, caller)
    request = caller / 'append.json'
    request.write_text(json.dumps({'text': 'Supersedes my earlier explanation: borrowing is temporary access.', 'confirmed': True}))
    run([cli, 'append', '--workspace', course, '--record', fixtures['learning-record'][0], '--request', request], caller)
    updated = read_md(learning, caller)
    assert updated.startswith(original) and 'Supersedes my earlier explanation: borrowing is temporary access.' in updated
    historical = root / 'historical'
    historical.mkdir()
    legacy = fixtures['mission'][1]
    mq(caller, '.', legacy, ['--no-clobber', '-o', str(historical / 'MISSION.md')])
    selected = caller / 'selected.json'
    selected.write_text(json.dumps(['MISSION.md']))
    run([cli, 'upgrade', '--workspace', historical, '--artifacts', selected], caller)
    assert read_md(historical / 'MISSION.md', caller) == '---\nschemaVersion: teach-mission/v2\n---\n' + legacy
    aliased = root / 'aliased'
    aliased.mkdir()
    (aliased / 'learning-records').symlink_to(course / 'learning-records', target_is_directory=True)
    before_refusal = learning.read_bytes()
    run([cli, 'append', '--workspace', aliased, '--record', fixtures['learning-record'][0], '--request', request], caller, expected=1)
    assert learning.read_bytes() == before_refusal
    assert lock.read_bytes() == b'caller lock must remain unchanged\n'
    assert sorted(p.name for p in caller.iterdir()) == ['append.json', 'mq.lock', 'selected.json']

bundle = repo / 'mise/conf.d/devtools-agent/bundles'
marketplace = json.loads((bundle / '.claude-plugin/marketplace.json').read_text())
plugin = json.loads((bundle / 'matt-pocock/.claude-plugin/plugin.json').read_text())
entry = next(p for p in marketplace['plugins'] if p['name'] == plugin['name'])
assert entry['version'] == plugin['version']
expected = json.loads(pathlib.Path(__file__).with_name('base-developer-entry.json').read_text())
assert next(p for p in marketplace['plugins'] if p['name'] == 'developer') == expected
print(json.dumps({'status': 'passed', 'candidate': str(repo), 'checks': checks, 'preserved': ['authored input', 'resume bytes', 'learning history', 'refused alias target', 'caller lock', 'developer catalogue entry'], 'fixtures_removed': True}, indent=2))
