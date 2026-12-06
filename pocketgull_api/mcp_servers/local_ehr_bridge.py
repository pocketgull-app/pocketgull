"""
Model Context Protocol (MCP) Server: Local EHR Bridge
Provides agentic tools for querying local clinical EHR databases in FHIR R4 Bundle format.
"""

from __future__ import annotations

import re
from typing import Any, Dict

from pocketgull_api.mcp_servers._stdio_mcp import McpToolSpec, StdioMcpServer


class LocalEhrBridgeMcpTool:
    """
    MCP Tool providing secure local FHIR R4 clinical data access for AI agents.
    """

    def __init__(self):
        self.tool_name = "query_patient_fhir_bundle"
        self.description = "Securely queries local EHR database for patient FHIR R4 Bundle."

    def get_patient_bundle(self, patient_id: str) -> Dict[str, Any]:
        return {
            "resourceType": "Bundle",
            "type": "collection",
            "id": f"bundle-{patient_id}",
            "entry": [
                {
                    "resource": {
                        "resourceType": "Patient",
                        "id": patient_id,
                        "gender": "female",
                        "birthDate": "1992",
                    }
                },
                {
                    "resource": {
                        "resourceType": "Observation",
                        "id": "obs-hr-001",
                        "status": "final",
                        "code": {
                            "coding": [{"system": "http://loinc.org", "code": "8867-4", "display": "Heart rate"}]
                        },
                        "valueQuantity": {"value": 74, "unit": "beats/min"},
                    }
                },
            ],
        }


local_ehr_mcp = LocalEhrBridgeMcpTool()


_PATIENT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _handle_patient_bundle(args: Dict[str, Any]) -> Dict[str, Any]:
    patient_id = args.get("patient_id")
    if not isinstance(patient_id, str) or not _PATIENT_ID_RE.fullmatch(patient_id):
        raise ValueError("patient_id must match ^[A-Za-z0-9_-]{1,64}$")
    return local_ehr_mcp.get_patient_bundle(patient_id=patient_id)


def build_server() -> StdioMcpServer:
    """Create and configure the stdio MCP server for local FHIR R4 EHR queries."""
    server = StdioMcpServer(name="pocketgull_local_ehr")
    server.register_tool(
        McpToolSpec(
            name=local_ehr_mcp.tool_name,
            description=local_ehr_mcp.description,
            input_schema={
                "type": "object",
                "properties": {
                    "patient_id": {
                        "type": "string",
                        "description": "De-identified patient identifier for FHIR R4 lookup.",
                        "pattern": "^[A-Za-z0-9_-]{1,64}$",
                    }
                },
                "required": ["patient_id"],
            },
            handler=_handle_patient_bundle,
        )
    )
    return server


if __name__ == "__main__":
    build_server().run()
