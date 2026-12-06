"""Deterministic smoke verifier for workspace MCP configs and stdio servers."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]


def verify_json_configs() -> None:
    for rel in (".agents/plugins.json", ".agents/mcp_config.json"):
        path = ROOT / rel
        json.loads(path.read_text(encoding="utf-8"))
        print(f"PASS json: {rel}")


def verify_mcp_servers() -> None:
    checks = [
        ("pocketgull_api.mcp_servers.pubmed_search", "pubmed_search", {"search_term": "hypertension"}),
        ("pocketgull_api.mcp_servers.local_ehr_bridge", "query_patient_fhir_bundle", {"patient_id": "patient-001"}),
    ]
    for mod, tool, args in checks:
        reqs = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": tool, "arguments": args}},
        ]
        payload = "\n".join(json.dumps(r) for r in reqs) + "\n"
        proc = subprocess.run(
            [sys.executable, "-m", mod],
            cwd=str(ROOT),
            input=payload,
            text=True,
            capture_output=True,
            check=True,
        )
        lines = [json.loads(line) for line in proc.stdout.strip().splitlines()]
        assert len(lines) == 3, f"{mod}: expected 3 responses, got {len(lines)}"
        assert lines[1]["result"]["tools"][0]["name"] == tool
        assert lines[2]["result"]["isError"] is False
        print(f"PASS stdio: {mod} ({tool})")


if __name__ == "__main__":
    verify_json_configs()
    verify_mcp_servers()
