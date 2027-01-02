"""PocketGull Teach-Back Gate FastAPI module.

Enforces strict Pydantic v2 verification rules for clinician teach-back
decisions, computes a canonical SHA-256 audit hash, and appends an
HL7 FHIR R4 Provenance resource to a zero-egress local JSONL audit log.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

AUDIT_LOG_PATH = Path(
    os.getenv("TEACH_BACK_AUDIT_LOG_PATH", "./local_fhir_provenance.jsonl")
)
MAX_REQUEST_BYTES = 1 * 1024 * 1024  # 1 MB ceiling

FHIR_REF_PATTERN = re.compile(
    r"^(Observation|MedicationStatement|AllergyIntolerance|Condition)/[A-Za-z0-9\-\.]{1,64}$"
)
PRACTITIONER_REF_PATTERN = re.compile(r"^Practitioner/[A-Za-z0-9\-\.]{1,64}$")
OPTION_ID_PATTERN = re.compile(r"^[A-Za-z0-9\-\.]{1,128}$")

_AUDIT_LOG_LOCK = threading.Lock()


class CommitAuditPayload(BaseModel):
    """Strict verification payload required to commit a teach-back decision."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    adapter: Literal["sentinel", "rxguard"]
    selectedOptionId: str = Field(..., min_length=1, max_length=128)
    evidenceRefs: list[str] = Field(..., min_length=1, max_length=20)
    counterfactualAcknowledged: Literal[True]
    rationale: str = Field(..., min_length=12, max_length=2000)
    verifiedAtIso: datetime

    @field_validator("selectedOptionId")
    @classmethod
    def validate_option_id(cls, value: str) -> str:
        if not OPTION_ID_PATTERN.match(value):
            raise ValueError(
                "Invalid selectedOptionId. Expected 1-128 characters matching [A-Za-z0-9.-]."
            )
        return value

    @field_validator("evidenceRefs")
    @classmethod
    def validate_fhir_refs(cls, refs: list[str]) -> list[str]:
        for ref in refs:
            if not FHIR_REF_PATTERN.match(ref):
                raise ValueError(
                    f"Invalid FHIR evidence reference '{ref}'. Expected format: ResourceType/id."
                )
        return refs

    @field_validator("rationale")
    @classmethod
    def strip_and_check_rationale(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 12:
            raise ValueError("Rationale must be at least 12 non-whitespace characters.")
        return cleaned

    @field_validator("verifiedAtIso")
    @classmethod
    def require_timezone_aware(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError(
                "verifiedAtIso must be timezone-aware (include 'Z' or UTC offset)."
            )
        return value


class ProvenanceResponse(BaseModel):
    """Response containing the SHA-256 audit hash and HL7 FHIR R4 Provenance."""

    auditHash: str
    provenance: dict[str, Any]


def build_fhir_r4_provenance(
    payload: CommitAuditPayload, clinician_ref: str
) -> tuple[str, dict[str, Any]]:
    """Compute canonical SHA-256 digest and construct FHIR R4 Provenance resource."""
    recorded_iso = datetime.now(timezone.utc).isoformat()
    provenance_id = str(uuid.uuid4())

    canonical_body = json.dumps(
        {
            "adapter": payload.adapter,
            "selectedOptionId": payload.selectedOptionId,
            "evidenceRefs": sorted(payload.evidenceRefs),
            "counterfactualAcknowledged": payload.counterfactualAcknowledged,
            "rationale": payload.rationale,
            "verifiedAtIso": payload.verifiedAtIso.isoformat(),
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    audit_hash = hashlib.sha256(canonical_body).hexdigest()

    target_resource = (
        f"Condition/{payload.selectedOptionId}"
        if payload.adapter == "sentinel"
        else f"DetectedIssue/{payload.selectedOptionId}"
    )

    provenance: dict[str, Any] = {
        "resourceType": "Provenance",
        "id": provenance_id,
        "target": [{"reference": target_resource}],
        "occurredDateTime": payload.verifiedAtIso.isoformat(),
        "recorded": recorded_iso,
        "reason": [
            {
                "coding": [
                    {
                        "system": "http://terminology.hl7.org/CodeSystem/v3-ActReason",
                        "code": "TREAT",
                        "display": "Treatment",
                    }
                ],
                "text": payload.rationale,
            }
        ],
        "activity": {
            "coding": [
                {
                    "system": "http://terminology.hl7.org/CodeSystem/v3-DataOperation",
                    "code": "VERIFY",
                    "display": "Verify",
                }
            ]
        },
        "agent": [
            {
                "type": {
                    "coding": [
                        {
                            "system": "http://terminology.hl7.org/CodeSystem/provenance-participant-type",
                            "code": "verifier",
                            "display": "Verifier",
                        }
                    ]
                },
                "who": {"reference": clinician_ref},
            },
            {
                "type": {
                    "coding": [
                        {
                            "system": "http://terminology.hl7.org/CodeSystem/provenance-participant-type",
                            "code": "assembler",
                            "display": "Assembler",
                        }
                    ]
                },
                "who": {"display": f"PocketGull Adapter ({payload.adapter})"},
            },
        ],
        "entity": [
            {
                "role": "source",
                "what": {"reference": ref},
            }
            for ref in payload.evidenceRefs
        ],
        "signature": [
            {
                "type": [
                    {
                        "system": "urn:iso-astm:E1762-95:2013",
                        "code": "1.2.840.10065.1.12.1.5",
                        "display": "Verification Signature",
                    }
                ],
                "when": recorded_iso,
                "who": {"reference": clinician_ref},
                "sigFormat": "application/json",
                "data": audit_hash,
            }
        ],
    }

    return audit_hash, provenance


def _append_audit_record(
    log_path: Path, audit_hash: str, provenance: dict[str, Any]
) -> None:
    """Thread-safely append one provenance record to the local JSONL audit log."""
    with _AUDIT_LOG_LOCK:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as log_file:
            log_file.write(
                json.dumps({"auditHash": audit_hash, "provenance": provenance}) + "\n"
            )


router = APIRouter(tags=["Teach-Back Gate"])


@router.post(
    "/api/v1/teach-back/commit",
    response_model=ProvenanceResponse,
    status_code=status.HTTP_201_CREATED,
)
async def commit_verified_decision(
    payload: CommitAuditPayload, request: Request, response: Response
) -> ProvenanceResponse:
    """Verify a teach-back decision and emit a signed HL7 FHIR R4 Provenance record."""
    clinician_ref = request.headers.get("X-Clinician-Ref", "Practitioner/local-user")
    if not PRACTITIONER_REF_PATTERN.match(clinician_ref):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="X-Clinician-Ref header must use format 'Practitioner/{id}'.",
        )

    audit_hash, provenance = build_fhir_r4_provenance(payload, clinician_ref)
    await run_in_threadpool(_append_audit_record, AUDIT_LOG_PATH, audit_hash, provenance)

    response.headers["X-Audit-Hash"] = audit_hash
    return ProvenanceResponse(auditHash=audit_hash, provenance=provenance)


app = FastAPI(title="PocketGull Teach-Back Gate API", version="1.0.0")


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next: Any) -> Response:
    """Enforce payload size guard and Mozilla HTTP Observatory 125+ headers."""
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            length = int(content_length)
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Invalid Content-Length header."},
            )
        if length > MAX_REQUEST_BYTES:
            return JSONResponse(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                content={"detail": "Request body exceeds 1MB limit."},
            )

    response = await call_next(request)
    response.headers["Strict-Transport-Security"] = (
        "max-age=31536000; includeSubDomains; preload"
    )
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["Cross-Origin-Embedder-Policy"] = "credentialless"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none';"
    )
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    return response


@app.get("/health", tags=["Meta"])
async def health() -> dict[str, str]:
    """Liveness probe for the standalone Teach-Back Gate service."""
    return {"status": "ok", "service": "pocketgull-teach-back-gate"}


app.include_router(router)
