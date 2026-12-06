"""Minimal zero-dependency JSON-RPC 2.0 stdio MCP server helper."""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional


@dataclass(frozen=True)
class McpToolSpec:
    """Definition and handler for a single MCP tool."""

    name: str
    description: str
    input_schema: Dict[str, Any]
    handler: Callable[[Dict[str, Any]], Any]


class StdioMcpServer:
    """Lightweight JSON-RPC 2.0 stdio server implementing the MCP tool lifecycle."""

    PROTOCOL_VERSION = "2024-11-05"
    MAX_LINE_BYTES = 1_048_576  # 1 MiB per JSON-RPC message line

    def __init__(self, name: str, version: str = "0.1.0") -> None:
        self.name = name
        self.version = version
        self._tools: Dict[str, McpToolSpec] = {}

    def register_tool(self, spec: McpToolSpec) -> None:
        """Register an MCP tool specification."""
        self._tools[spec.name] = spec

    def handle_request(self, message: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Process a single JSON-RPC 2.0 request and return a response, or None for notifications."""
        method = message.get("method")
        req_id = message.get("id")
        params = message.get("params") or {}

        # Notifications have no id and must not receive a response.
        if req_id is None:
            return None

        if method == "initialize":
            return self._ok(
                req_id,
                {
                    "protocolVersion": self.PROTOCOL_VERSION,
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": self.name, "version": self.version},
                },
            )

        if method == "ping":
            return self._ok(req_id, {})

        if method == "tools/list":
            tools_payload: List[Dict[str, Any]] = [
                {
                    "name": t.name,
                    "description": t.description,
                    "inputSchema": t.input_schema,
                }
                for t in self._tools.values()
            ]
            return self._ok(req_id, {"tools": tools_payload})

        if method == "tools/call":
            return self._handle_tool_call(req_id, params)

        return self._error(req_id, -32601, f"Method not found: {method}")

    def _handle_tool_call(
        self, req_id: Any, params: Dict[str, Any]
    ) -> Dict[str, Any]:
        tool_name = params.get("name")
        arguments = params.get("arguments") or {}
        spec = self._tools.get(tool_name)
        if spec is None:
            return self._error(req_id, -32602, f"Unknown tool: {tool_name}")

        try:
            result = spec.handler(arguments)
            text = (
                result
                if isinstance(result, str)
                else json.dumps(result, indent=2, ensure_ascii=True)
            )
            return self._ok(
                req_id,
                {"content": [{"type": "text", "text": text}], "isError": False},
            )
        except Exception as exc:  # noqa: BLE001
            return self._ok(
                req_id,
                {
                    "content": [{"type": "text", "text": f"Tool error: {exc}"}],
                    "isError": True,
                },
            )

    @staticmethod
    def _ok(req_id: Any, result: Dict[str, Any]) -> Dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _error(req_id: Any, code: int, message: str) -> Dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}

    def run(self) -> None:
        """Read newline-delimited JSON-RPC requests from stdin and write responses to stdout."""
        while True:
            raw_line = sys.stdin.readline(self.MAX_LINE_BYTES + 1)
            if not raw_line:
                break
            if len(raw_line) > self.MAX_LINE_BYTES and not raw_line.endswith("\n"):
                # Drain remainder of oversized line so framing stays aligned.
                while True:
                    chunk = sys.stdin.readline(self.MAX_LINE_BYTES)
                    if not chunk or chunk.endswith("\n"):
                        break
                resp = self._error(None, -32600, "Request exceeds maximum line size")
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
                continue

            line = raw_line.strip()
            if not line:
                continue
            try:
                message = json.loads(line)
            except json.JSONDecodeError as exc:
                resp = self._error(None, -32700, f"Parse error: {exc}")
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
                continue

            if not isinstance(message, dict):
                resp = self._error(None, -32600, "Invalid Request: expected JSON object")
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
                continue

            response = self.handle_request(message)
            if response is not None:
                sys.stdout.write(json.dumps(response) + "\n")
                sys.stdout.flush()
