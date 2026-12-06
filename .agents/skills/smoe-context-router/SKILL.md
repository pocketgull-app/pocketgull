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

## Project Ataxia Guardrails
1. **Top-K Cap (`K <= 2`):** Load and apply at most 2 specialized skills per turn.
2. **4-Slot Ceiling:** Present at most 4 concurrent focal points, decisions, or findings.
3. **Zero-Manual-Typing:** Execute file edits, tests, and verification commands directly.
4. **White Marble Steps Exit:** Verify clean `git status -sb` and passing checks before wrapping.
