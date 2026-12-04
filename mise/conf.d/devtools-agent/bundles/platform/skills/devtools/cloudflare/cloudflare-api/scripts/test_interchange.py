"""Exercise the offline owning commands with isolated native and CSV fixtures."""

import csv
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("interchange.py")


class InterchangeTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.source = self.root / "input"
        self.output = self.root / "output"

    def run_command(self, operation, identity=(), success=True):
        before = self.source.read_bytes()
        self.output.write_bytes(b"retained output\n")
        result = subprocess.run([sys.executable, str(SCRIPT), operation, str(self.source), "--output", str(self.output), *identity], capture_output=True)
        self.assertEqual(result.returncode, 0 if success else 1, result.stderr.decode())
        self.assertEqual(self.source.read_bytes(), before)
        self.assertEqual(result.stdout, b"")
        if not success:
            self.assertEqual(self.output.read_bytes(), b"retained output\n")
        return self.output.read_bytes()

    def write_rows(self, rows):
        stream = io.StringIO(newline="")
        csv.writer(stream).writerows(rows)
        self.source.write_bytes(stream.getvalue().encode())

    def test_txt_roundtrip_preserves_exact_values(self):
        content = '"v=spf1 include:例.example, ~all"\r\nline "two"\nlast'
        response = {"success": True, "errors": [], "messages": [], "result": [{"id": "fixture", "created_on": "fixture", "modified_on": "fixture", "type": "TXT", "name": "example.com", "content": content, "proxied": False, "ttl": 1}], "result_info": {"page": 1, "total_pages": 1, "count": 1, "total_count": 1}}
        self.source.write_text(json.dumps(response), encoding="utf-8")
        exported = self.run_command("dns-export")
        self.source.write_bytes(exported)
        for identity in [("--contract", "cloudflare-dns-csv/v1"), ("--legacy",)]:
            output = json.loads(self.run_command("dns-preflight", identity))
            self.assertEqual(output, {"posts": [{"type": "TXT", "name": "example.com", "content": content, "proxied": False, "ttl": 1}]})

    def test_native_provider_metadata_roundtrip(self):
        record = {"type": "A", "name": "example.com", "content": "192.0.2.1", "proxied": True, "ttl": 1}
        metadata = {"id": "fixture", "created_on": "2026-01-01T00:00:00Z", "modified_on": "2026-01-02T00:00:00Z", "proxiable": True, "meta": {"auto_added": False, "managed_by_apps": False, "managed_by_argo_tunnel": False}, "settings": {}, "comment": None, "tags": [], "comment_modified_on": None, "tags_modified_on": None}
        for overrides in [{}, {"meta": {}, "comment": ""}]:
            response = {"success": True, "errors": [], "messages": [], "result": [{**record, **metadata, **overrides}], "result_info": {"page": 1, "total_pages": 1, "count": 1, "total_count": 1}}
            self.source.write_text(json.dumps(response))
            exported = self.run_command("dns-export")
            self.source.write_bytes(exported)
            self.assertEqual(json.loads(self.run_command("dns-preflight", ("--contract", "cloudflare-dns-csv/v1"))), {"posts": [record]})

    def test_content_only_dns_types_preserve_current_and_historical_values(self):
        rows = [["NS", "sub.example.com", "ns1.example.net", "false"], ["PTR", "1.2.0.192.in-addr.arpa", "host.example.net", "false"]]
        for identity in [("--legacy",), ("--contract", "cloudflare-dns-csv/v1")]:
            self.write_rows(rows)
            posts = json.loads(self.run_command("dns-preflight", identity))["posts"]
            self.assertEqual(posts, [{"type": row[0], "name": row[1], "content": row[2], "proxied": False, "ttl": 1} for row in rows])
        for record_type in ["NS", "PTR"]:
            for content, proxied in [("bad\ntarget", "false"), ("target.example.net", "true")]:
                self.write_rows([[record_type, "example.com", content, proxied]])
                self.run_command("dns-preflight", ("--legacy",), success=False)
        for record_type in ["MX", "CAA", "CERT", "DNSKEY", "DS", "HTTPS", "LOC", "NAPTR", "SMIMEA", "SRV", "SSHFP", "SVCB", "TLSA", "URI", "UNKNOWN"]:
            self.write_rows([[record_type, "example.com", "unrepresented data", "false"]])
            self.run_command("dns-preflight", ("--legacy",), success=False)

    def test_redirect_order_duplicates_and_expression_escaping(self):
        paths = ['/a,"\\or true', '/first', '/first', '/例']
        rows = [[path, "https://example.com/new,a?x=1&y=2"] for path in paths]
        self.write_rows(rows)
        for identity in [("--contract", "cloudflare-redirect-csv/v1"), ("--legacy",)]:
            rules = json.loads(self.run_command("redirect-preflight", identity))["rules"]
            self.assertEqual([json.loads(rule["expression"][len("(http.request.uri.path eq "):-1]) for rule in rules], paths)
            self.assertEqual([rule["action_parameters"]["from_value"] for rule in rules], [{"target_url": {"value": row[1]}, "status_code": 301} for row in rows])

    def test_bad_later_row_never_publishes_partial_body(self):
        for text in ['A,example.com,192.0.2.1,false\nTXT,example.com,ok,maybe\n', 'A,example.com,192.0.2.1,false\nTXT,example.com,"unclosed,false', 'A,example.com,192.0.2.1,false\nTXT,example.com,a"b,false\n', 'A,example.com,192.0.2.1,false\nTXT,example.com,"a"tail,false\n', 'A,example.com,192.0.2.1,false\n\n', 'A,example.com,192.0.2.1,false,extension\n']:
            with self.subTest(text=text):
                self.source.write_text(text)
                self.run_command("dns-preflight", ("--legacy",), success=False)

    def test_unknown_identity_never_falls_back_to_legacy(self):
        self.write_rows([["A", "example.com", "192.0.2.1", "false"]])
        for identity in [(), ("--contract", "cloudflare-dns-csv/v2"), ("--contract", "cloudflare-redirect-csv/v1"), ("--contract", "")]:
            self.run_command("dns-preflight", identity, success=False)

    def test_unsafe_dns_values_are_refused(self):
        for row in [["MX", "example.com", "mail.example.com", "false"], ["TXT", "example.com", "txt", "true"], ["A", "example.com", "::1", "false"], ["CNAME", "example.com", "bad\ntarget", "false"]]:
            self.write_rows([row])
            self.run_command("dns-preflight", ("--legacy",), success=False)

    def test_unsafe_redirect_later_rows_are_refused(self):
        for row in [["/bad\npath", "https://example.com"], ["/ok", "https://user:secret@example.com"], ["/ok", "javascript:alert(1)"], ["/query?x", "https://example.com"], ["/ok", "https://example.com/a\r\nb"]]:
            self.write_rows([["/good", "https://example.com"], row])
            self.run_command("redirect-preflight", ("--legacy",), success=False)

    def test_export_refuses_lossy_unknown_or_incomplete_native_inputs(self):
        base = {"success": True, "errors": [], "result": [{"type": "A", "name": "example.com", "content": "192.0.2.1", "proxied": False, "ttl": 1}], "result_info": {"page": 1, "total_pages": 1, "count": 1, "total_count": 1}}
        cases = []
        for field, value in [("comment", "authored"), ("tags", ["authored"]), ("settings", {"ipv4_only": False}), ("meta", {"unknown": False}), ("meta", {"auto_added": "unknown"}), ("settings", []), ("tags", None), ("unknown", {}), ("unknown", {"keep": True}), ("ttl", 300), ("schemaVersion", "future/v9")]:
            case = json.loads(json.dumps(base))
            case["result"][0][field] = value
            cases.append(case)
        for field, value in [("total_pages", 2), ("total_count", 2)]:
            case = json.loads(json.dumps(base))
            case["result_info"][field] = value
            cases.append(case)
        case = json.loads(json.dumps(base))
        case["schemaVersion"] = "future/v9"
        cases.append(case)
        for case in cases:
            self.source.write_text(json.dumps(case))
            self.run_command("dns-export", success=False)
        self.source.write_text('{"success":true,"success":false}')
        self.run_command("dns-export", success=False)

    def test_output_cannot_overwrite_source_or_follow_symlink(self):
        self.write_rows([["A", "example.com", "192.0.2.1", "false"]])
        before = self.source.read_bytes()
        for destination in [self.source, self.output]:
            if destination == self.output:
                self.output.symlink_to(self.source)
            result = subprocess.run([sys.executable, str(SCRIPT), "dns-preflight", str(self.source), "--legacy", "--output", str(destination)], capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(self.source.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
