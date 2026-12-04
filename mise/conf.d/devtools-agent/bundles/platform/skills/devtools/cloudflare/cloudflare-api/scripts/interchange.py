#!/usr/bin/env python3
"""Offline CSV preflight. Outputs are CSV or native provider request bodies, never authority."""

import argparse
import csv
import io
import ipaddress
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlsplit

DNS = "cloudflare-dns-csv/v1"
REDIRECT = "cloudflare-redirect-csv/v1"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["dns-export", "dns-preflight", "redirect-preflight"])
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, help="Atomic local output; default stdout")
    identity = parser.add_mutually_exclusive_group()
    identity.add_argument("--contract")
    identity.add_argument("--legacy", action="store_true", help="Explicitly select historical headerless CSV")
    args = parser.parse_args()
    expected = REDIRECT if args.operation == "redirect-preflight" else DNS
    try:
        if args.contract is not None and args.contract != expected:
            raise ValueError("Unsupported contract for this operation")
        if args.operation == "dns-export":
            if args.legacy:
                raise ValueError("Export produces the current contract, not legacy output")
        elif args.contract is None and not args.legacy:
            raise ValueError("Select --contract or --legacy explicitly")
        with args.input.open(encoding="utf-8", newline="") as source:
            text = source.read()
        if args.operation == "dns-export":
            output = export_dns(json.loads(text, object_pairs_hook=unique_object))
        else:
            rows = read_csv(text, 2 if expected == REDIRECT else 4)
            body = {"posts": [dns_record(row) for row in rows]} if expected == DNS else {"rules": [redirect_rule(row) for row in rows]}
            output = json.dumps(body, ensure_ascii=False, indent=2) + "\n"
        publish(output, args.output, args.input)
    except (ValueError, OSError, csv.Error) as error:
        # Do not echo source content, credentials, or native payloads in errors.
        print("Interchange rejected: " + (str(error) if isinstance(error, ValueError) and not isinstance(error, (json.JSONDecodeError, UnicodeError)) else "invalid or unreadable input/output"), file=sys.stderr)
        return 1
    return 0


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate native JSON field")
        result[key] = value
    return result


def read_csv(text, width):
    if not text or "\x00" in text or text.startswith("\ufeff"):
        raise ValueError("Expected nonempty UTF-8 CSV without BOM or NUL")
    # Python's strict reader still permits quotes inside unquoted fields.
    state = "start"
    for position, character in enumerate(text):
        if state != "quoted" and character == "\r" and text[position:position + 2] != "\r\n":
            raise ValueError("CSV record separators must be LF or CRLF")
        if state == "quoted":
            if character == '"':
                state = "closed"
        elif state == "closed":
            if character == '"':
                state = "quoted"
            elif character in ",\r\n":
                state = "start"
            else:
                raise ValueError("Unexpected character after closing CSV quote")
        elif character == '"':
            if state != "start":
                raise ValueError("Quote inside unquoted CSV field")
            state = "quoted"
        elif character in ",\r\n":
            state = "start"
        else:
            state = "plain"
    if state == "quoted":
        raise ValueError("Unclosed CSV quote")
    rows = list(csv.reader(io.StringIO(text, newline=""), strict=True))
    if not rows or any(len(row) != width for row in rows):
        raise ValueError("Unexpected CSV column count or blank row")
    return rows


def dns_record(row):
    record_type, name, content, proxied = row
    if record_type not in {"A", "AAAA", "CNAME", "NS", "PTR", "TXT"}:
        raise ValueError("DNS type needs fields outside this four-column interchange")
    if not re.fullmatch(r"[^\s,\x00-\x1f\x7f]+", name) or not content or "\x00" in content:
        raise ValueError("DNS name or content is empty or unsafe")
    if proxied not in {"true", "false"} or (proxied == "true" and record_type not in {"A", "AAAA", "CNAME"}):
        raise ValueError("Expected a supported DNS proxied boolean")
    if record_type in {"A", "AAAA"}:
        try:
            address = ipaddress.ip_address(content)
        except ValueError:
            raise ValueError("Invalid DNS address") from None
        if address.version != (4 if record_type == "A" else 6):
            raise ValueError("DNS address family does not match type")
    if record_type in {"CNAME", "NS", "PTR"} and not re.fullmatch(r"[^\s,\x00-\x1f\x7f]+", content):
        raise ValueError("Unsafe DNS target")
    return {"type": record_type, "name": name, "content": content, "proxied": proxied == "true", "ttl": 1}


def redirect_rule(row):
    old_path, new_url = row
    if not old_path.startswith("/") or any(ord(c) < 32 or ord(c) == 127 for c in old_path) or "?" in old_path or "#" in old_path:
        raise ValueError("Redirect source must be a path without controls, query, or fragment")
    target = urlsplit(new_url)
    if target.scheme not in {"http", "https"} or not target.hostname or target.username is not None or target.password is not None or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in new_url):
        raise ValueError("Redirect target must be an absolute HTTP(S) URL without credentials or whitespace")
    return {"expression": "(http.request.uri.path eq " + json.dumps(old_path, ensure_ascii=False) + ")", "description": "Redirect " + old_path, "action": "redirect", "action_parameters": {"from_value": {"target_url": {"value": new_url}, "status_code": 301}}}


def export_dns(response):
    if not isinstance(response, dict) or set(response) - {"success", "errors", "messages", "result", "result_info"}:
        raise ValueError("Unsupported native response fields or explicit identity")
    if response.get("success") is not True or response.get("errors") != [] or not isinstance(response.get("result"), list):
        raise ValueError("Expected a successful native DNS list response")
    records = response["result"]
    info = response.get("result_info")
    if not isinstance(info, dict) or any(type(info.get(key)) is not int for key in ("page", "total_pages", "count", "total_count")) or info.get("page") != 1 or info.get("total_pages") != 1 or info.get("count") != len(records) or info.get("total_count") != len(records):
        raise ValueError("Export requires proof of one complete page; retain the native response otherwise")
    rows = []
    for record in records:
        # Only provider metadata and neutral optional fields can be omitted.
        if not isinstance(record, dict) or set(record) - {"type", "name", "content", "proxied", "ttl", "id", "created_on", "modified_on", "proxiable", "meta", "settings", "comment", "tags", "comment_modified_on", "tags_modified_on"}:
            raise ValueError("DNS fields cannot be preserved in CSV; retain the native response")
        if ("settings" in record and record["settings"] != {}) or ("comment" in record and record["comment"] not in (None, "")) or ("tags" in record and record["tags"] != []):
            raise ValueError("Authored DNS options cannot be preserved in CSV; retain the native response")
        meta = record.get("meta", {})
        if not isinstance(meta, dict) or set(meta) - {"auto_added", "managed_by_apps", "managed_by_argo_tunnel"} or any(type(value) is not bool for value in meta.values()):
            raise ValueError("Unknown DNS metadata; retain the native response")
        if "proxiable" in record and type(record["proxiable"]) is not bool:
            raise ValueError("Invalid provider DNS metadata; retain the native response")
        if type(record.get("ttl")) is not int or record["ttl"] != 1 or type(record.get("proxied")) is not bool:
            raise ValueError("DNS TTL/proxied cannot be represented safely")
        if any(not isinstance(record.get(key), str) for key in ("type", "name", "content")):
            raise ValueError("DNS text fields must be strings")
        row = [record["type"], record["name"], record["content"], str(record["proxied"]).lower()]
        dns_record(row)
        rows.append(row)
    if not rows:
        raise ValueError("Empty DNS export is not an importable interchange")
    output = io.StringIO(newline="")
    csv.writer(output, lineterminator="\r\n").writerows(rows)
    return output.getvalue()


def publish(text, destination, source):
    if destination is None:
        sys.stdout.write(text)
        return
    if destination.resolve() == source.resolve() or destination.is_symlink():
        raise ValueError("Output must not replace the input or a symlink")
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="", dir=destination.parent, delete=False) as stream:
            temporary = stream.name
            stream.write(text)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, destination)
    finally:
        if temporary is not None and os.path.exists(temporary):
            os.unlink(temporary)


if __name__ == "__main__":
    sys.exit(main())
