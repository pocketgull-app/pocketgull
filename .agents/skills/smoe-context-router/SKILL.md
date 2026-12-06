---
name: smoe-context-router
description: Sparse Mixture-of-Experts (SMoE) router for PocketGull workspace skills. Use when a task spans multiple domains to select Top-K (max 2) active skills deterministically and enforce a 4-slot Project Ataxia output budget.
---

# SMoE Context Router

Act as a sparse gating router over `.agents/skills/` and active plugins. Keep unrelated domains dormant, select **Top-K (`K <= 2`)** domain experts deterministically, and merge output under a strict **4-slot budget**.

## 1. Routing Table & Deterministic Tie-Breaker
- **Clinical / FHIR / Safety:** **Primary:** `clinical-auditor` | **Secondary (by intent):** `teledentistry_systemic` or `msa_ai_governance`
- **Security / HTTP Headers / IAM:** **Primary:** `observatory-125-guard` | **Secondary:** `gcp-iam-guard` (IAM/Cloud) or `jpp-auditor` (preflight)
- **Frontend / Angular / WebMCP:** **Primary:** `antigravity_swe_google` | **Secondary:** `build-webmcp-tools` (WebMCP) or `audit_and_optimize` (Lighthouse)
- **3D Anatomy / Motion / Type:** **Primary:** `threejs_anatomy` | **Secondary:** `ethical_clinical_motion` or `caslon_type_design`
- **ML / JAX / GPU / Edge:** **Primary:** `jax-flax-nnx-pipeline` | **Secondary:** `nvidia-gpu-acceleration` (CUDA) or `local-edge-trainer` (ROCm/local)
- **Mobile / Flutter / Android:** **Primary:** `android-cli` | **Secondary:** `flutter_a11y_agent`
- **Cognitive Load / Scoping:** **Primary:** `cognitive-scaffolding` | **Secondary:** `dial-paired-counterweights`

**Tie-Breaker Rules:**
1. Lock the domain-specific gate/auditor as **Primary** first.
2. Pick **Secondary (`K = 2`)** strictly by the user's intent verb.
3. **Single-Expert Ceiling (`K = 1`):** If only one expert directly matches the task, use `K = 1` rather than forcing a second expert.

## 2. Strict 4-Slot Output Budget
- **Slot 1 (Verdict & Active Experts):** Selected Top-K experts (`K <= 2`), target scope, and pass/hold/triage status in 1–2 lines.
- **Slot 2 (Primary Expert Findings):** Concise findings from Expert #1 grounded strictly in observed files/command output.
- **Slot 3 (Secondary Expert Findings):** Concise findings from Expert #2 (or omit/merge if `K = 1`).
- **Slot 4 (Actionable Patch or Gate Decision):** Single concrete fix, verification command, or hold/ship decision.

## 3. Read-Only Observation, Self-Healing & Pre-Mutation Gate
- **Zero Side Effects During Audit:** Inspect files and run read-only checks before mutating state; pause for explicit confirmation before external publishes, sends, billing/IAM changes, or destructive actions.
- **Self-Healing & Circuit Breaker:** Run deterministic verifiers (e.g., `python .agents/skills/smoe-context-router/scripts/verify_mcp_smoke.py`) after MCP/config edits; patch root causes from exact diagnostics with a max 2-retry circuit breaker.
- **Strict Grounding:** Never cite unverified paths, symbols, or counts; mark missing runtime/target visibility explicitly as `UNOBSERVED`.

## 4. Boundary Examples (Machine Teaching)
- **Canonical Pass:** Task = *"Add a FHIR R4 observation endpoint and check CSP headers"* -> `K = 2` (`clinical-auditor` + `observatory-125-guard`), <= 4 slots, `scripts/verify_mcp_smoke.py` run.
- **Near-Miss Trap (Reject):** Task spans 4 domains -> Do NOT load 4 skills or dump an 8-section checklist. Pick the Top 2 blocking domains and cap output at 4 slots.

## 5. Falsifiable Pre-Output Gate
Before replying, verify:
- `expert_count <= 2` and `slot_count <= 4`
- `grounding_check`: Every file path, symbol, metric, or test result was directly observed or explicitly flagged `UNOBSERVED`
- `mutation_lock`: Zero external publishes, sends, or destructive actions executed without explicit confirmation
- `zero_manual_typing`: All edits and verifications executed directly via tools
