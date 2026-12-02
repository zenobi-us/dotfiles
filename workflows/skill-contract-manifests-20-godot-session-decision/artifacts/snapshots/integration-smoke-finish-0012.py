"""Exercise unchanged Godot startup in an isolated candidate fixture."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

source = Path.cwd()
with tempfile.TemporaryDirectory(prefix="godot-finish-smoke-") as temporary:
    root = Path(temporary)
    home = root / "home"
    project = root / "project"
    home.mkdir()
    project.mkdir()
    (project / "project.godot").write_text('[application]\nconfig/features=PackedStringArray("4.5", "C#", "Forward Plus")\n')
    state = home / ".godot-prompter/state"
    state.mkdir(parents=True)
    preferences = state / (hashlib.sha256(str(project).encode()).hexdigest()[:16] + ".json")
    preferences.write_text(json.dumps({"schemaVersion": "godot-project-preferences/v1", "project": str(project), "mode": "mentor", "level": "beginner", "language": "csharp", "section_offer": "declined"}))
    before = preferences.read_bytes()
    mode = preferences.stat().st_mode
    environment = dict(os.environ)
    for key in ["CLAUDE_PLUGIN_ROOT", "CURSOR_PLUGIN_ROOT", "COPILOT_CLI"]:
        environment.pop(key, None)
    environment.update(HOME=str(home), XDG_CONFIG_HOME=str(home / "config"), XDG_DATA_HOME=str(home / "data"), XDG_CACHE_HOME=str(home / "cache"), MISE_CONFIG_DIR=str(home / "mise"), MISE_CACHE_DIR=str(home / "mise-cache"), MISE_BUN_VERSION="1.4.4", MISE_DATA_DIR=os.environ.get("MISE_DATA_DIR", str(Path(os.environ["HOME"]) / ".local/share/mise")))
    hook = source / "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh"
    result = subprocess.run(["bash", str(hook)], cwd=project, env=environment, capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stderr
    assert "Mentor mode is ACTIVE" in result.stdout
    assert "Godot 4.5" in result.stdout
    assert preferences.read_bytes() == before
    assert preferences.stat().st_mode == mode
    print(json.dumps({"mentor_card": True, "godot_version": "4.5", "preference_bytes_and_mode_preserved": True, "native_host_tested": False}))
