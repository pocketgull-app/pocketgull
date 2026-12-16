---
name: fhir-hipaa
description: "FHIR R4 Bundle conformance, DOMPurify sanitization, HIPAA §164.514 Safe Harbor patient de-identification, and Zero-ePHI CI guardrails. Activate when touching PatientStateService, FHIR exports, patient fixtures, or security/privacy pipelines."
---

# FHIR R4 & HIPAA Safe Harbor Invariants

## 1. FHIR R4 Serialization & State
- **`PatientStateService` Single Source of Truth**: Keep transient/encrypted patient state in Angular Signals without unmanaged RxJS subscription leaks.
- **Strict FHIR R4 Bundle Conformance**: Any patient symptoms, vitals, history, or care-plan payloads crossing API, storage, or export boundaries MUST validate against FHIR R4 Bundle schemas (`npm run fhir:audit`).
- **DOMPurify Sanitization**: Sanitize all incoming and outgoing untrusted string fields with DOMPurify before persistence or rendering.

## 2. HIPAA §164.514 Safe Harbor De-Identification
- **Zero Live ePHI in Repo, Logs, or Tests**: Mock fixtures, E2E specs, and telemetry MUST contain zero real patient identifiers, SSNs, MRNs, or unmasked PII (`npm run hipaa:ci-guard` and `npm run taint:scan`).
- **Approved Archetypes**: Use de-identified comparative/demographic archetypes (e.g., `Homo Sapiens (Female, Neurological, 34y)`) or documented historical scientific luminaries (`Curie`, `Darwin`, `Kahlo`, `Ramanujan`, `Smith`, `Pauling`).

## 3. Mandatory Verification & SCOPE Posture
- Changes touching FHIR schemas, de-identification, or patient persistence automatically ratchet to **SCOPE `Risk: HIGH`** (`<= 150`-line Agent-Dev Loop cap).
- Run **`pilpul` + `shokunin`**: test malformed bundles, prototype-pollution keys (`__proto__`, `constructor`), payload size ceilings, and execute `npm run fhir:audit && npm run hipaa:ci-guard && npm run sentinel:audit`.
