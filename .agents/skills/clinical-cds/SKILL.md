---
name: clinical-cds
description: "FDA 520(o) Non-Device Clinical Decision Support boundaries, SECURITY.md §2 Gemini Safety Filter policy, pocketgull_api FastAPI/Pydantic v2 ML standards, and clinical craft-mode misfire prevention."
---

# Clinical CDS, Safety Filters & ML Sidecar Standards

## 1. FDA Section 520(o) Non-Device CDS Boundary
- PocketGull delivers **assistive Clinical Decision Support** and peer-reviewed evidence synthesis so licensed healthcare professionals can independently review the underlying clinical basis.
- **Strict Claim Prohibition**: Never present system outputs as autonomous clinical diagnosis, standalone medical device orders, or a substitute for a licensed healthcare practitioner's independent judgment.
- Surface uncertainty bands, source citations, and missing-data caveats explicitly whenever summarizing clinical findings.

## 2. Gemini Medical Safety Filter Configuration (`SECURITY.md §2`)
- **Permitted Relaxation (`DANGEROUS_CONTENT = OFF`)**: Allowed strictly inside clinical synthesis workflows so legitimate biomedical terminology (toxicology, overdose, self-harm screening, surgical trauma, oncology pharmacology) is not false-positive blocked during acute care review.
- **Non-Negotiable Abuse Guardrails**: Keep `HARM_CATEGORY_HARASSMENT`, `HARM_CATEGORY_HATE_SPEECH`, and `HARM_CATEGORY_SEXUALLY_EXPLICIT` enforced (`BLOCK_ONLY_HIGH` or stricter per `SECURITY.md §2`). Never disable all safety categories indiscriminately.

## 3. `pocketgull_api` FastAPI & Clinical ML Sidecar Rules
- **Pydantic v2 Strict Contracts**: Define explicit input bounds, physiological unit annotations (e.g., `SpO2` `%`, heart rate `bpm`, respiratory rate `breaths/min`), and NaN/Infinity rejection on all request and response models.
- **Event-Loop Hygiene**: Run CPU-bound scikit-learn / ONNX / statistical inference in bounded worker threadpools (`run_in_threadpool`) rather than blocking FastAPI `async def` handlers directly.
- **Deterministic Seeds & Goldens**: Pin random seeds in clinical classifier tests and assert calibration against de-identified reference fixtures.

## 4. SCOPE `Risk: HIGH` & Domain Misfire Ban
- Any change to clinical scoring, SpO2 thresholds, triage stratification, CDS Hooks, or safety filters ratchets to **SCOPE `Risk: HIGH`** (`<= 150`-line comprehension budget).
- **Required Mode Chord**: `pilpul` (adversarial boundary & race cross-examination) + `shokunin` (deterministic unit/property tests) + `gemba` (primary clinical/spec verification).
- **Hard Misfire Ban**: Never apply `wabi-sabi` (imperfection/warmth), `duende` (visceral rhetoric), or `ostranenie` (defamiliarization) to clinical algorithms, physiological thresholds, medication safety, or regulatory disclosures.
