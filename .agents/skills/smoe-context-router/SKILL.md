---
name: smoe-context-router
description: Sparse Mixture-of-Experts (SMoE) router for PocketGull workspace skills. Use when a task spans multiple domains to select Top-K (max 2) active skills and enforce a 4-slot Project Ataxia output ceiling.
---

# SMoE Context Router

Act as a sparse gating router over `.agents/skills/` and active plugins. Keep unrelated domains dormant and activate **Top-K (`K <= 2`)** domain skills per task.

## Routing Table (Task Domain -> Top-2 Skills)
- **Clinical / FHIR / Safety:** `clinical-auditor` + `teledentistry_systemic` (or `msa_ai_governance`)
- **Security / HTTP Headers / IAM:** `observatory-125-guard` + `gcp-iam-guard` (or `jpp-auditor`)
- **Frontend / Angular / WebMCP:** `antigravity_swe_google` + `build-webmcp-tools` (or `audit_and_optimize`)
- **3D Anatomy / Motion / Type:** `threejs_anatomy` + `ethical_clinical_motion` (or `caslon_type_design`)
- **ML / JAX / GPU / Edge:** `jax-flax-nnx-pipeline` + `nvidia-gpu-acceleration` (or `local-edge-trainer`)
- **Mobile / Flutter / Android:** `android-cli` + `flutter_a11y_agent`
- **Cognitive Load / Scoping:** `cognitive-scaffolding` + `dial-paired-counterweights`

## Boundary Examples (Machine Teaching)
- **Canonical Pass:** Task = *"Add a FHIR R4 observation endpoint and check CSP headers"* -> Activate `clinical-auditor` + `observatory-125-guard` (`K = 2`), return <= 4 slots, run `scripts/verify_mcp_smoke.py`.
- **Near-Miss Trap (Reject):** Task spans 4 domains -> Do NOT load 4 skills or dump an 8-section checklist. Pick the top 2 blocking domains, defer the rest, and cap output at 4 slots.

## Self-Healing & Circuit Breaker
1. Run deterministic verifiers (e.g., `python .agents/skills/smoe-context-router/scripts/verify_mcp_smoke.py`) after MCP/config edits.
2. On failure, patch the root cause from the exact stderr/JSON diagnostic—never cast to `any` or silence errors.
3. **Circuit Breaker:** Max 2 self-heal retries per failure signature; if the same error repeats, stop and report the exact blocker.

## Pre-Output Falsifiable Gate (1-In / 1-Out)
Before replying, verify:
- [ ] Active experts `<= 2` and output slots `<= 4`
- [ ] Every cited file path, symbol, and test result was directly observed
- [ ] Zero manual-typing instructions given to the user
