import hashlib, json, os, pathlib, shutil, subprocess, sys, tempfile

SOURCE = pathlib.Path(sys.argv[2]).resolve()
OUT = pathlib.Path(__file__).parent
GODOT = SOURCE / 'mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot'
DOCS = {str(GODOT / 'project/SKILL.md'), str(GODOT / 'godot-mentor/SKILL.md')}
VARIANTS = ['mentor', 'normal', 'legacy', 'missing', 'invalid', 'future', 'collision', 'unreadable']

def metadata(path):
    data = path.read_bytes()
    return {'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data), 'mode': oct(path.stat().st_mode & 0o777)}

def excluded():
    paths = subprocess.check_output(['git', 'ls-files', '-z', 'mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot', 'mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts'], cwd=SOURCE).decode().split('\0')
    return {p: metadata(SOURCE / p) for p in paths if p and str(SOURCE / p) not in DOCS}

def fixture_snapshot(root):
    result = {}
    for variant in VARIANTS:
        home = root / ('home-' + variant)
        files = {}
        for file in sorted((home / '.godot-prompter/state').iterdir()):
            mode = file.stat().st_mode & 0o777
            if not mode & 0o400:
                file.chmod(mode | 0o400)
            value = metadata(file)
            file.chmod(mode)
            value['mode'] = oct(mode)
            files[str(file.relative_to(home))] = value
        result[variant] = files
    return result

def write(name, value):
    with (OUT / name).open('x') as file:
        json.dump(value, file, indent=2)
        file.write('\n')

if sys.argv[1] == 'prepare':
    root = pathlib.Path(tempfile.mkdtemp(prefix='godot-session-docs-'))
    project = root / 'repo/source'
    project.mkdir(parents=True)
    (project / 'project.godot').write_text('[application]\nconfig/features=PackedStringArray("4.5", "C#", "Forward Plus")\n')
    (root / 'empty').mkdir()
    for variant in VARIANTS:
        state = root / ('home-' + variant) / '.godot-prompter/state'
        state.mkdir(parents=True)
        value = {'schemaVersion': 'godot-project-preferences/v1', 'project': str(project), 'mode': 'mentor', 'level': 'beginner', 'language': 'csharp', 'section_offer': 'declined', 'metadata': {'synthetic': True}}
        if variant == 'normal': value['mode'] = 'normal'
        if variant == 'legacy': del value['schemaVersion']
        if variant == 'future': value['schemaVersion'] = 'godot-project-preferences/v99'
        if variant == 'collision': value['project'] = str(root / 'other')
        if variant != 'missing':
            file = state / (hashlib.sha256(str(project).encode()).hexdigest()[:16] + '.json')
            file.write_text('{broken' if variant == 'invalid' else json.dumps(value, indent=2) + '\n')
            if variant == 'unreadable': file.chmod(0)
    write('before.json', {'fixture_root': str(root), 'excluded': excluded(), 'fixtures': fixture_snapshot(root)})
    print('Prepared synthetic preferences before documentation edits; captured excluded hashes and modes.')
    sys.exit(0)

before = json.loads((OUT / 'before.json').read_text())
root = pathlib.Path(before['fixture_root'])
project = root / 'repo/source'
identity = subprocess.check_output(['git', 'rev-parse', 'HEAD', 'HEAD^{tree}'], cwd=SOURCE).decode().splitlines()
bun = subprocess.check_output(['mise', 'which', 'bun'], cwd=SOURCE).decode().strip()
registration = json.loads((GODOT / 'hooks/sessionstart.json').read_text())['hooks']['SessionStart'][0]['hooks'][0]['command']
base = dict(os.environ)
for key in ['CLAUDE_PLUGIN_ROOT', 'CURSOR_PLUGIN_ROOT', 'COPILOT_CLI', 'CLAUDE_PROJECT_DIR', 'COPILOT_PROJECT_DIR', 'MISE_BUN_VERSION']:
    base.pop(key, None)
records = []

def invoke(runtime, variant, host, implementation, cwd):
    home = root / ('home-' + ('mentor' if variant in ['nested-project', 'non-godot', 'wired-instructions'] else variant))
    env = dict(base, HOME=str(home), XDG_CONFIG_HOME=str(home / 'config'), XDG_CACHE_HOME=str(home / 'cache'), XDG_DATA_HOME=str(home / 'data'), MISE_CONFIG_DIR=str(home / 'mise-config'), MISE_CACHE_DIR=str(home / 'mise-cache'), MISE_DATA_DIR=os.environ.get('MISE_DATA_DIR', str(pathlib.Path(os.environ['HOME']) / '.local/share/mise')))
    env['PATH'] = str(pathlib.Path(env['MISE_DATA_DIR']) / 'shims') + os.pathsep + env['PATH']
    if runtime == 'configured': env['MISE_BUN_VERSION'] = '1.4.4'
    if host == 'claude' or implementation == 'registered': env['CLAUDE_PLUGIN_ROOT'] = str(GODOT.parents[2])
    if host == 'cursor': env['CURSOR_PLUGIN_ROOT'] = str(GODOT.parents[2])
    if host == 'copilot': env['COPILOT_CLI'] = '1'
    argv = ['bash', '-c', registration] if implementation == 'registered' else ([bun, str(GODOT / 'project/scripts/session_start.ts')] if implementation == 'ts' else ['bash', str(GODOT / 'project/scripts/session_start.sh')])
    result = subprocess.run(argv, cwd=cwd, env=env, capture_output=True, text=True, timeout=30)
    records.append({'runtime': runtime, 'variant': variant, 'host': host, 'implementation': implementation, 'argv': argv, 'cwd': str(cwd), 'env_overrides': {k: v for k, v in env.items() if base.get(k) != v}, 'exit_code': result.returncode, 'stdout': result.stdout, 'stderr': result.stderr})

for runtime in ['configured', 'missing-version']:
    for variant in VARIANTS:
        for host in (['claude', 'cursor', 'copilot', 'generic'] if variant == 'mentor' else ['claude']):
            for implementation in ['registered', 'ts', 'sh']:
                invoke(runtime, variant, host, implementation, project)
    for variant, cwd in [('nested-project', root / 'repo'), ('non-godot', root / 'empty')]:
        for implementation in ['ts', 'sh']:
            invoke(runtime, variant, 'claude', implementation, cwd)
    # Write a synthetic instructions fixture, never source or user instructions.
    instructions = project / 'AGENTS.md'
    instructions.write_text('## GodotPrompter\n\nUse matching domain skills.\n')
    for implementation in ['ts', 'sh']:
        invoke(runtime, 'wired-instructions', 'claude', implementation, project)
    assert instructions.read_text() == '## GodotPrompter\n\nUse matching domain skills.\n'
    instructions.unlink()

after = {'excluded': excluded(), 'fixtures': fixture_snapshot(root)}
checks = {
    'excluded_hashes_bytes_modes_unchanged': before['excluded'] == after['excluded'],
    'fixture_hashes_bytes_modes_unchanged': before['fixtures'] == after['fixtures'],
    'registered_permission_failure_retained': all(r['exit_code'] == 126 and 'Permission denied' in r['stderr'] for r in records if r['implementation'] == 'registered'),
    'typescript_silent_exit_zero': all(r['exit_code'] == 0 and not r['stdout'] and not r['stderr'] for r in records if r['implementation'] == 'ts'),
    'all_shell_exits_zero': all(r['exit_code'] == 0 for r in records if r['implementation'] == 'sh'),
    'configured_mentor_mode_card': all('Mentor mode is ACTIVE' in r['stdout'] for r in records if r['runtime'] == 'configured' and r['implementation'] == 'sh' and r['variant'] in ['mentor', 'legacy', 'nested-project', 'wired-instructions']),
    'no_unapproved_mentor_fallback': all('Mentor mode is ACTIVE' not in r['stdout'] for r in records if r['implementation'] == 'sh' and (r['runtime'] == 'missing-version' or r['variant'] in ['normal', 'missing', 'invalid', 'future', 'collision', 'unreadable', 'non-godot'])),
    'live_renderer_csharp_version': all('Godot 4.5' in r['stdout'] and 'Forward Plus renderer' in r['stdout'] and 'C# project' in r['stdout'] for r in records if r['implementation'] == 'sh' and r['variant'] != 'non-godot'),
    'no_level_language_or_metadata_injection': all('"level"' not in r['stdout'] and '"language"' not in r['stdout'] and 'synthetic' not in r['stdout'] for r in records),
    'no_project_silent': all(not r['stdout'] for r in records if r['variant'] == 'non-godot'),
    'missing_runtime_reported': all('No version is set for shim: bun' in r['stderr'] for r in records if r['runtime'] == 'missing-version' and r['implementation'] == 'sh' and r['variant'] != 'non-godot'),
    'instructions_existing_section_suppresses_offer': all('Offer once' not in r['stdout'] for r in records if r['variant'] == 'wired-instructions'),
    'configured_refusal_suppresses_offer': all('Offer once' not in r['stdout'] for r in records if r['runtime'] == 'configured' and r['implementation'] == 'sh' and r['variant'] in ['mentor', 'normal', 'legacy', 'nested-project']),
    'failed_or_absent_refusal_allows_offer': all('Offer once' in r['stdout'] for r in records if r['implementation'] == 'sh' and r['variant'] in ['missing', 'invalid', 'future', 'collision', 'unreadable']),
}
for host, key in [('claude', 'hookSpecificOutput'), ('cursor', 'additional_context'), ('copilot', 'additionalContext'), ('generic', 'additionalContext')]:
    checks['shell_envelope_' + host] = all(key in json.loads(r['stdout']) for r in records if r['implementation'] == 'sh' and r['variant'] == 'mentor' and r['host'] == host)
write('hook-probe.json', {'source': str(SOURCE), 'source_commit': identity[0], 'source_tree': identity[1], 'fixture_root': str(root), 'bun': bun, 'records': records, 'after': after, 'checks': checks, 'all_passed': all(checks.values()), 'host_limit': 'Linux environment simulations only; no native host acceptance claim.'})
print(json.dumps({'source_commit': identity[0], 'source_tree': identity[1], 'cases': len(records), 'checks': checks}, indent=2))
shutil.rmtree(root)
assert all(checks.values()), 'See retained probe for failed assertions.'
