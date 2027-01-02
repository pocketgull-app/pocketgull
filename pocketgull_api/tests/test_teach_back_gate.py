"""Unit and FHIR R4B conformance tests for PocketGull Teach-Back Gate API.

Every test_* function takes zero arguments so the suite runs cleanly under
both pytest and pocketgull_api/run_tests.py.
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
from fhir.resources.R4B.provenance import Provenance

API_DIR = Path(__file__).resolve().parent.parent
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

import teach_back_gate  # noqa: E402

VALID_RXGUARD_PAYLOAD = {
    "adapter": "rxguard",
    "selectedOptionId": "warfarin-amiodarone-hold",
    "evidenceRefs": [
        "Observation/egfr-2026-12",
        "MedicationStatement/warfarin-5mg",
    ],
    "counterfactualAcknowledged": True,
    "rationale": "Confirmed recent INR elevation; holding warfarin dose pending repeat lab.",
    "verifiedAtIso": "2026-12-27T20:49:00Z",
}

EXPECTED_OBSERVATORY_HEADERS = {
    "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    "cross-origin-embedder-policy": "credentialless",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "SAMEORIGIN",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none';",
    "permissions-policy": "geolocation=(), microphone=(), camera=()",
}


def _with_temp_audit_log() -> tuple[tempfile.TemporaryDirectory[str], Path]:
    tmp = tempfile.TemporaryDirectory()
    log_path = Path(tmp.name) / "local_fhir_provenance.jsonl"
    teach_back_gate.AUDIT_LOG_PATH = log_path
    return tmp, log_path


def test_valid_rxguard_commit_emits_r4b_provenance_and_jsonl() -> None:
    original_path = teach_back_gate.AUDIT_LOG_PATH
    tmp, log_path = _with_temp_audit_log()
    try:
        client = TestClient(teach_back_gate.app)
        resp = client.post(
            "/api/v1/teach-back/commit",
            headers={"X-Clinician-Ref": "Practitioner/dr-gear-01"},
            json=VALID_RXGUARD_PAYLOAD,
        )
        assert resp.status_code == 201, resp.text
        body = resp.json()
        audit_hash = body["auditHash"]
        provenance = body["provenance"]

        assert len(audit_hash) == 64
        assert resp.headers["x-audit-hash"] == audit_hash
        assert provenance["signature"][0]["data"] == audit_hash
        assert provenance["target"][0]["reference"] == "DetectedIssue/warfarin-amiodarone-hold"
        assert provenance["agent"][0]["who"]["reference"] == "Practitioner/dr-gear-01"
        assert provenance["agent"][1]["who"]["display"] == "PocketGull Adapter (rxguard)"
        assert len(provenance["entity"]) == 2

        validated = Provenance.model_validate(provenance)
        assert validated.get_resource_type() == "Provenance"

        lines = log_path.read_text(encoding="utf-8").splitlines()
        assert len(lines) == 1
        record = json.loads(lines[0])
        assert record["auditHash"] == audit_hash
        assert record["provenance"]["id"] == provenance["id"]
    finally:
        teach_back_gate.AUDIT_LOG_PATH = original_path
        tmp.cleanup()


def test_valid_sentinel_commit_default_clinician_and_order_invariant_hash() -> None:
    original_path = teach_back_gate.AUDIT_LOG_PATH
    tmp, _ = _with_temp_audit_log()
    try:
        client = TestClient(teach_back_gate.app)
        payload_a = {
            "adapter": "sentinel",
            "selectedOptionId": "sepsis-bundle-1",
            "evidenceRefs": [
                "Condition/sepsis-suspected",
                "AllergyIntolerance/penicillin-hx",
            ],
            "counterfactualAcknowledged": True,
            "rationale": "Reviewed lactate rise and beta-lactam allergy history prior to commit.",
            "verifiedAtIso": "2026-12-27T20:49:00+00:00",
        }
        payload_b = {
            **payload_a,
            "evidenceRefs": list(reversed(payload_a["evidenceRefs"])),
        }

        resp_a = client.post("/api/v1/teach-back/commit", json=payload_a)
        resp_b = client.post("/api/v1/teach-back/commit", json=payload_b)
        assert resp_a.status_code == 201, resp_a.text
        assert resp_b.status_code == 201, resp_b.text

        body_a = resp_a.json()
        body_b = resp_b.json()
        assert body_a["auditHash"] == body_b["auditHash"]
        assert body_a["provenance"]["target"][0]["reference"] == "Condition/sepsis-bundle-1"
        assert body_a["provenance"]["agent"][0]["who"]["reference"] == "Practitioner/local-user"
        Provenance.model_validate(body_a["provenance"])
    finally:
        teach_back_gate.AUDIT_LOG_PATH = original_path
        tmp.cleanup()


def test_schema_and_adversarial_payloads_rejected_422() -> None:
    original_path = teach_back_gate.AUDIT_LOG_PATH
    tmp, log_path = _with_temp_audit_log()
    try:
        client = TestClient(teach_back_gate.app)
        invalid_payloads = [
            {**VALID_RXGUARD_PAYLOAD, "extraField": "nope"},
            {**VALID_RXGUARD_PAYLOAD, "__proto__": {"polluted": True}},
            {**VALID_RXGUARD_PAYLOAD, "constructor": {"prototype": {}}},
            {**VALID_RXGUARD_PAYLOAD, "counterfactualAcknowledged": False},
            {**VALID_RXGUARD_PAYLOAD, "evidenceRefs": []},
            {
                **VALID_RXGUARD_PAYLOAD,
                "evidenceRefs": [f"Observation/obs-{i}" for i in range(21)],
            },
            {**VALID_RXGUARD_PAYLOAD, "evidenceRefs": ["Patient/123"]},
            {**VALID_RXGUARD_PAYLOAD, "evidenceRefs": ["Observation/../../etc"]},
            {**VALID_RXGUARD_PAYLOAD, "rationale": "short"},
            {**VALID_RXGUARD_PAYLOAD, "rationale": " " * 20},
            {**VALID_RXGUARD_PAYLOAD, "verifiedAtIso": "2026-12-27T20:49:00"},
            {**VALID_RXGUARD_PAYLOAD, "selectedOptionId": "../evil"},
        ]
        for payload in invalid_payloads:
            resp = client.post("/api/v1/teach-back/commit", json=payload)
            assert resp.status_code == 422, f"Expected 422 for {payload}, got {resp.status_code}: {resp.text}"
        assert not log_path.exists()
    finally:
        teach_back_gate.AUDIT_LOG_PATH = original_path
        tmp.cleanup()


def test_invalid_clinician_ref_header_rejected_400() -> None:
    original_path = teach_back_gate.AUDIT_LOG_PATH
    tmp, log_path = _with_temp_audit_log()
    try:
        client = TestClient(teach_back_gate.app)
        for bad_ref in ["Patient/123", "Practitioner/", "Practitioner/../admin"]:
            resp = client.post(
                "/api/v1/teach-back/commit",
                headers={"X-Clinician-Ref": bad_ref},
                json=VALID_RXGUARD_PAYLOAD,
            )
            assert resp.status_code == 400, f"Expected 400 for {bad_ref}, got {resp.status_code}"
            assert (
                resp.json()["detail"]
                == "X-Clinician-Ref header must use format 'Practitioner/{id}'."
            )
        assert not log_path.exists()
    finally:
        teach_back_gate.AUDIT_LOG_PATH = original_path
        tmp.cleanup()


def test_observatory_125_headers_on_commit_and_health() -> None:
    original_path = teach_back_gate.AUDIT_LOG_PATH
    tmp, _ = _with_temp_audit_log()
    try:
        client = TestClient(teach_back_gate.app)
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "ok"

        commit_resp = client.post(
            "/api/v1/teach-back/commit",
            headers={"X-Clinician-Ref": "Practitioner/dr-gear-01"},
            json=VALID_RXGUARD_PAYLOAD,
        )
        assert commit_resp.status_code == 201

        for resp in (health_resp, commit_resp):
            for header_name, expected_value in EXPECTED_OBSERVATORY_HEADERS.items():
                assert (
                    resp.headers.get(header_name) == expected_value
                ), f"Header {header_name} mismatch: {resp.headers.get(header_name)}"
    finally:
        teach_back_gate.AUDIT_LOG_PATH = original_path
        tmp.cleanup()
