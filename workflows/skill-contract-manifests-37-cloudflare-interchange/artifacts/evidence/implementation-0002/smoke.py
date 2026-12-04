"""Source-bound offline acceptance run. Uses only synthetic fixtures and local output files."""
import csv
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys

source = Path(sys.argv[1]).resolve()
evidence = Path(__file__).resolve().parent
owner = source / "mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api"
script = owner / "scripts/interchange.py"
shared = Path("/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts")
commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=source, text=True).strip()
tree = subprocess.check_output(["git", "rev-parse", "HEAD^{tree}"], cwd=source, text=True).strip()
checks = []


def run(argv, expected=0):
    result = subprocess.run([str(value) for value in argv], cwd=source, capture_output=True, text=True)
    number = len(checks) + 1
    log = evidence / f"check-{number:02}.json"
    log.write_text(json.dumps({"argv": [str(value) for value in argv], "cwd": str(source), "exit_code": result.returncode, "source_commit": commit, "source_tree": tree, "stdout": result.stdout, "stderr": result.stderr}, indent=2) + "\n")
    checks.append({"argv": [str(value) for value in argv], "cwd": str(source), "exit_code": result.returncode, "source_commit": commit, "source_tree": tree, "summary": "Expected rejection; retained bytes verified" if expected else "Passed", "ref": f"artifacts/evidence/implementation-0002/{log.name}"})
    assert result.returncode == expected, result.stderr
    return result


def csv_fixture(name, rows):
    stream = io.StringIO(newline="")
    csv.writer(stream).writerows(rows)
    path = evidence / name
    path.write_bytes(stream.getvalue().encode())
    return path


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def command(operation, input_path, output, *identity, expected=0):
    before = digest(input_path)
    retained = output.read_bytes() if output.exists() else None
    result = run([sys.executable, "-B", script, operation, input_path, "--output", output, *identity], expected)
    assert digest(input_path) == before
    if expected:
        assert output.read_bytes() == retained
    return result


content = '"TXT,quoted"\r\nUnicode: 例 🌐\nlast "line"'
record = {"id": "synthetic-id", "created_on": "2026-01-01T00:00:00Z", "modified_on": "2026-01-01T00:00:00Z", "type": "TXT", "name": "example.invalid", "content": content, "proxied": False, "ttl": 1}
native = {"success": True, "errors": [], "messages": [], "result": [record], "result_info": {"page": 1, "total_pages": 1, "count": 1, "total_count": 1}}
response = evidence / "captured-native-fixture.json"
response.write_text(json.dumps(native, ensure_ascii=False, indent=2) + "\n")
csv_path = evidence / "export.csv"
command("dns-export", response, csv_path)
for flag in [("--contract", "cloudflare-dns-csv/v1"), ("--legacy",)]:
    output = evidence / ("dns-current.json" if len(flag) == 2 else "dns-historical.json")
    command("dns-preflight", csv_path, output, *flag)
    assert json.loads(output.read_text()) == {"posts": [{key: value for key,value in record.items() if key not in {"id", "created_on", "modified_on"}}]}
redirects = csv_fixture("redirects.csv", [['/first,"\\or true', "https://example.invalid/例,a"], ["/last", "https://example.invalid/last"], ["/last", "https://example.invalid/duplicate"]])
for flag in [("--contract", "cloudflare-redirect-csv/v1"), ("--legacy",)]:
    output = evidence / ("redirect-current.json" if len(flag) == 2 else "redirect-historical.json")
    command("redirect-preflight", redirects, output, *flag)
    rules = json.loads(output.read_text())["rules"]
    assert [json.loads(rule["expression"][len("(http.request.uri.path eq "):-1]) for rule in rules] == ['/first,"\\or true', "/last", "/last"]
    assert [rule["action_parameters"]["from_value"]["target_url"]["value"] for rule in rules] == ["https://example.invalid/例,a", "https://example.invalid/last", "https://example.invalid/duplicate"]
retained = evidence / "retained-output.json"
retained.write_bytes(b"retained output bytes\n")
malformed = evidence / "malformed.csv"
malformed.write_bytes(b'A,example.invalid,192.0.2.1,false\nTXT,example.invalid,"unclosed,false')
command("dns-preflight", malformed, retained, "--legacy", expected=1)
command("dns-preflight", csv_path, retained, "--contract", "cloudflare-dns-csv/v999", expected=1)
unsafe = csv_fixture("unsafe-redirect.csv", [["/valid", "https://example.invalid"], ["/bad\npath", "https://example.invalid"]])
command("redirect-preflight", unsafe, retained, "--legacy", expected=1)
for label, mutate in [("unknown-authored-field", lambda data: data["result"][0].update({"futureField": {"preserve": "authored"}})), ("conflicting-identity", lambda data: data.update({"schemaVersion": "cloudflare-dns-csv/v999", "contract": "cloudflare-dns-csv/v1"})), ("incomplete-pagination", lambda data: data["result_info"].update({"total_pages": 2, "total_count": 2}))]:
    data = json.loads(json.dumps(native))
    mutate(data)
    path = evidence / f"{label}.json"
    path.write_text(json.dumps(data) + "\n")
    command("dns-export", path, retained, expected=1)
run([sys.executable, "-B", "-m", "unittest", "discover", "-s", owner / "scripts", "-p", "test_interchange.py", "-v"])
run([shared, "validate", "--skill", owner])
for contract in ["cloudflare-dns-csv/v1", "cloudflare-redirect-csv/v1"]:
    run([shared, "resolve", "--skill", owner, "--contract", contract])
(evidence / "validation-results.json").write_text(json.dumps(checks, indent=2) + "\n")
print(json.dumps({"source_commit": commit, "source_tree": tree, "checks": len(checks), "result": "passed", "preservation": "All source bytes unchanged; all rejected writes retained output bytes", "network": "No provider access or credential read"}))
