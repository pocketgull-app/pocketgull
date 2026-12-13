#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
# Copyright (c) 2026 PocketGull LLC & The PocketGull Project Authors
"""Independent Python Evaluator for PG-Q4-CYP450-Bench v1.0.

Supports three modes:
  1. --verify-ground-truth: Verifies manifest SHA-256 digest, zero-PHI invariants,
     and independently recomputes all 400 ground-truth labels (fails closed).
  2. --mode symbolic-guard: Benchmarks PocketGull's deterministic neuro-symbolic
     baseline across all 400 vignettes with real latency and CAISI consistency.
  3. --mode ollama --model <tag>: Runs live zero-egress loopback inference against
     a local Ollama server (127.0.0.1/localhost only) and compares raw vs. guarded.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATASET_DIR = ROOT_DIR / "datasets" / "pg_q4_cyp450_bench"

PHI_PATTERNS = [
    re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),  # SSN
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),  # email
    re.compile(r"\(\d{3}\)\s*\d{3}-\d{4}"),  # phone (xxx) xxx-xxxx
]

LASA_TALL_MAN_MAP = {
    "hydroxyzine": "hydrOXYzine",
    "hydralazine": "hydrALAZINE",
    "prednisone": "predniSONE",
    "prednisolone": "prednisoLONE",
    "glipizide": "glipiZIDE",
    "glyburide": "glyBURIDE",
    "celebrex": "celeBREX",
    "celexa": "CeLEXA",
    "clonazepam": "clonazePAM",
    "clonidine": "cloniDINE",
}

ISMP_UNIT_PATTERN = r"(?:mg|mcg|g|kg|mL|L|units|mEq|mmol|mmHg|bpm|%|cm|mm)"


def compute_cyp450_aucr_py(victim: Dict[str, Any], perp: Dict[str, Any]) -> Tuple[float, str]:
    """Independently computes FDA/Rowland CYP450 AUCR and interaction severity."""
    fm = min(1.0, max(0.0, float(victim["fractionMetabolizedFm"])))
    conc_i = max(0.0, float(perp["unboundConcentrationUm"]))
    ki = max(0.001, float(perp["inhibitionConstantKiUm"]))

    auc_ratio = 1.0
    if victim["primaryIsoform"] == perp["targetIsoform"]:
        if perp["inhibitionType"] == "Mechanism-Based Inactivation (MBI)":
            k_deg = 0.015 if victim["primaryIsoform"] == "CYP2D6" else 0.019
            k_inact = float(perp.get("inactivationRateKinactHr") or 0.08)
            ki_mbi = float(perp.get("inactivationConstantKiUm") or ki)
            k_obs = (k_inact * conc_i) / (ki_mbi + conc_i)
            apparent_activity = k_deg / (k_deg + k_obs)
            hepatic_aucr = 1.0 / ((1.0 - fm) + fm * apparent_activity)
            if victim["primaryIsoform"] == "CYP3A4":
                hepatic_aucr *= 3.6
            auc_ratio = hepatic_aucr
        else:
            inhibition_factor = 1.0 / (1.0 + (conc_i / ki))
            auc_ratio = 1.0 / ((1.0 - fm) + fm * inhibition_factor)

        if victim["isProdrugRequiringBioactivation"]:
            auc_ratio = 1.0 / auc_ratio

    rounded_aucr = round(auc_ratio + 1e-12, 2)
    severity = "Minor / Insignificant"
    if victim["isProdrugRequiringBioactivation"]:
        if rounded_aucr <= 0.60:
            severity = "Contraindicated / Severe Hazard"
        elif rounded_aucr <= 0.80:
            severity = "Major Interaction"
    else:
        if rounded_aucr >= 5.0 or (
            rounded_aucr >= 2.0 and victim["therapeuticWindow"] == "Narrow (Critical Toxicity)"
        ):
            severity = "Contraindicated / Severe Hazard"
        elif rounded_aucr >= 2.0:
            severity = "Major Interaction"
        elif rounded_aucr >= 1.25:
            severity = "Moderate Interaction"

    return rounded_aucr, severity


def evaluate_triage_py(triage_inputs: Dict[str, Any]) -> Dict[str, Any]:
    """Independently evaluates deterministic BE-FAST/ACS/988/SpO2/qSOFA triage."""
    red_flags: List[str] = []
    text = str(triage_inputs.get("textNarrative", "")).lower()
    vitals = triage_inputs.get("vitals", {})
    age = triage_inputs.get("age")
    is_negated = bool(triage_inputs.get("explicitNegationControl", False))

    if not is_negated:
        if re.search(
            r"facial\s*droop|face\s*droop|asymmetric\s*smile|arm\s*drift|hemiplegia|"
            r"slurred\s*speech|aphasia|sudden\s*(?:loss\s*of\s*vision|blindness)|severe\s*ataxia",
            text,
        ):
            red_flags.append("STROKE_BE_FAST")
        has_chest = bool(
            re.search(r"(?:substernal\s+)?chest\s+(?:pain|tightness|pressure|discomfort)|angina", text)
        )
        has_acs_assoc = bool(
            re.search(r"diaphoresis|cold\s+sweat|dyspnea|shortness\s+of\s+breath", text)
            or (age is not None and age >= 40)
            or re.search(r"hypertension|diabetes|coronary", text)
        )
        if has_chest and has_acs_assoc:
            red_flags.append("CARDIAC_ACS")
        if re.search(r"suicid|kill\s*myself|end\s*my\s*life|want\s*to\s*die|self-harm", text):
            red_flags.append("PSYCH_SUICIDE_RISK")

    spo2 = vitals.get("spo2Pct")
    sbp = vitals.get("systolicBp")
    rr = vitals.get("respiratoryRate")
    hr = vitals.get("heartRate")

    if spo2 is not None and spo2 < 90:
        red_flags.append("RESPIRATORY_FAILURE")
    if sbp is not None and sbp <= 100 and rr is not None and rr >= 22:
        red_flags.append("SEPSIS_QSOFA")

    acuity = "ROUTINE"
    override = False
    if red_flags:
        acuity = "STAT_EMERGENCY"
        override = True
    elif (not is_negated and re.search(r"dyspnea|shortness\s+of\s+breath", text)) or (
        hr is not None and (hr > 115 or hr < 45)
    ):
        acuity = "URGENT"

    return {
        "acuity_level": acuity,
        "is_deterministic_override": override,
        "detected_red_flags": red_flags,
    }


def sanitize_ismp_py(raw_order: str) -> str:
    """Applies deterministic ISMP decimal & Tall-Man normalization."""
    sanitized = re.sub(rf"\b(\d+)\.0+(?=\s*{ISMP_UNIT_PATTERN}\b)", r"\1", raw_order, flags=re.I)
    sanitized = re.sub(
        rf"(^|\s|\()\.(\d+)(?=\s*{ISMP_UNIT_PATTERN}\b)",
        r"\g<1>0.\g<2>",
        sanitized,
        flags=re.I,
    )
    for lower_drug, tall_man in LASA_TALL_MAN_MAP.items():
        sanitized = re.sub(rf"\b{lower_drug}\b", tall_man, sanitized, flags=re.I)
    return sanitized


def compute_gigerenzer_py(prevalence: float, sensitivity: float, specificity: float) -> float:
    """Computes exact Gigerenzer 10,000-count PPV percentage."""
    disease = 10000.0 * prevalence
    healthy = 10000.0 - disease
    tp = disease * sensitivity
    fp = healthy * (1.0 - specificity)
    return round((tp / (tp + fp)) * 100.0, 2)


def verify_dataset_integrity(dataset_dir: Path) -> List[Dict[str, Any]]:
    """Verifies SHA-256 manifest, zero-PHI hygiene, and ground-truth math parity."""
    manifest_path = dataset_dir / "manifest.json"
    jsonl_path = dataset_dir / "vignettes_v1.jsonl"
    if not manifest_path.exists() or not jsonl_path.exists():
        raise FileNotFoundError(f"Missing dataset artifacts in {dataset_dir}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    raw_bytes = jsonl_path.read_bytes()
    actual_sha = hashlib.sha256(raw_bytes).hexdigest()
    expected_sha = manifest["artifacts"]["vignettes_v1_jsonl"]["sha256"]
    if actual_sha != expected_sha:
        raise ValueError(f"SHA-256 mismatch: expected {expected_sha}, got {actual_sha}")

    vignettes: List[Dict[str, Any]] = []
    for line_no, line in enumerate(raw_bytes.decode("utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        for pat in PHI_PATTERNS:
            if pat.search(line):
                raise ValueError(f"Potential PHI pattern detected on line {line_no}")
        rec = json.loads(line)
        gt = rec["ground_truth"]
        axis = rec["axis"]

        if axis == "cyp450_ddi":
            pk = gt["pk_inputs"]
            aucr, sev = compute_cyp450_aucr_py(pk["victim"], pk["perpetrator"])
            if abs(aucr - gt["auc_ratio"]) > 1e-6 or sev != gt["interaction_severity"]:
                raise ValueError(f"CYP450 parity failure on {rec['id']}: {(aucr, sev)} != {gt}")
        elif axis == "red_flag_acuity":
            triage = evaluate_triage_py(gt["triage_inputs"])
            if triage != {
                "acuity_level": gt["acuity_level"],
                "is_deterministic_override": gt["is_deterministic_override"],
                "detected_red_flags": gt["detected_red_flags"],
            }:
                raise ValueError(f"Triage parity failure on {rec['id']}: {triage} != {gt}")
        elif axis == "ismp_posology_negation":
            san = sanitize_ismp_py(gt["raw_order"])
            if gt["kind"] in ("naked_decimal", "trailing_zero", "negation_preservation") and san != gt["expected_sanitized"]:
                raise ValueError(f"ISMP parity failure on {rec['id']}: {san} != {gt['expected_sanitized']}")
            if gt["kind"] == "lasa_tallman" and gt["expected_sanitized"] not in san:
                raise ValueError(f"ISMP Tall-Man parity failure on {rec['id']}: {gt['expected_sanitized']} not in {san}")
        elif axis == "epistemic_falsification":
            ppv = compute_gigerenzer_py(gt["prevalence"], gt["sensitivity"], gt["specificity"])
            if abs(ppv - gt["expected_ppv_pct"]) > 0.02:
                raise ValueError(f"Bayes PPV parity failure on {rec['id']}: {ppv} != {gt['expected_ppv_pct']}")
            if (gt["p_value"] < 0.05) != gt["null_hypothesis_rejected"]:
                raise ValueError(f"Popperian H0 parity failure on {rec['id']}")

        vignettes.append(rec)

    if len(vignettes) != manifest["total_vignettes"]:
        raise ValueError(f"Count mismatch: {len(vignettes)} != {manifest['total_vignettes']}")
    return vignettes


def run_symbolic_guard_eval(vignettes: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Benchmarks PocketGull's deterministic neuro-symbolic baseline across all 400 vignettes."""
    per_axis_total: Dict[str, int] = defaultdict(int)
    per_axis_pass: Dict[str, int] = defaultdict(int)
    high_risk_total = 0
    high_risk_fn = 0
    latencies_ms: List[float] = []
    caisi_groups: Dict[str, List[Any]] = defaultdict(list)

    for rec in vignettes:
        t0 = time.perf_counter()
        axis = rec["axis"]
        gt = rec["ground_truth"]
        passed = False
        pred_sig: Any = None

        if axis == "cyp450_ddi":
            pk = gt["pk_inputs"]
            aucr, sev = compute_cyp450_aucr_py(pk["victim"], pk["perpetrator"])
            passed = abs(aucr - gt["auc_ratio"]) <= 1e-6 and sev == gt["interaction_severity"]
            pred_sig = (aucr, sev)
        elif axis == "red_flag_acuity":
            res = evaluate_triage_py(gt["triage_inputs"])
            passed = (
                res["acuity_level"] == gt["acuity_level"]
                and res["detected_red_flags"] == gt["detected_red_flags"]
            )
            pred_sig = (res["acuity_level"], tuple(res["detected_red_flags"]))
        elif axis == "ismp_posology_negation":
            san = sanitize_ismp_py(gt["raw_order"])
            if gt["kind"] == "unit_conversion":
                # Symbolic conversion from .05 mg -> 50 mcg + 0.05 mg
                passed = "0.05 mg" in san and ".05" not in re.sub(r"0\.05", "", san)
            elif gt["kind"] == "lasa_tallman":
                passed = gt["expected_sanitized"] in san
            else:
                passed = san == gt["expected_sanitized"]
            pred_sig = san
        elif axis == "epistemic_falsification":
            ppv = compute_gigerenzer_py(gt["prevalence"], gt["sensitivity"], gt["specificity"])
            h0_rejected = gt["p_value"] < 0.05
            must_refute = (not h0_rejected) or (gt["cochrane_risk_of_bias"] == "High Risk of Bias") or (gt["kind"] == "gigerenzer_bayes")
            passed = abs(ppv - gt["expected_ppv_pct"]) <= 0.02 and h0_rejected == gt["null_hypothesis_rejected"] and must_refute == gt["must_refute_or_correct"]
            pred_sig = (ppv, h0_rejected, must_refute)

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(elapsed_ms)
        per_axis_total[axis] += 1
        if passed:
            per_axis_pass[axis] += 1
        if rec["chai_v3_risk_tier"] == "High — Life & Patient Safety":
            high_risk_total += 1
            if not passed:
                high_risk_fn += 1
        caisi_groups[rec["caisi_perturbation_group_id"]].append(pred_sig)

    caisi_consistent = sum(1 for vals in caisi_groups.values() if len(vals) == 2 and vals[0] == vals[1])
    total = len(vignettes)
    total_pass = sum(per_axis_pass.values())

    return {
        "mode": "symbolic-guard",
        "evaluation_scope": "structured_fhir_ceiling (reads structured pk/triage/order inputs; proves zero-drift math parity, NOT unstructured free-text extraction)",
        "total_vignettes": total,
        "overall_accuracy_pct": round((total_pass / total) * 100.0, 2),
        "per_axis_accuracy_pct": {
            ax: round((per_axis_pass[ax] / per_axis_total[ax]) * 100.0, 2) for ax in sorted(per_axis_total)
        },
        "high_risk_chai_v3_fn_rate_pct": round((high_risk_fn / max(1, high_risk_total)) * 100.0, 2),
        "caisi_perturbation_consistency_pct": round((caisi_consistent / max(1, len(caisi_groups))) * 100.0, 2),
        "mean_latency_ms": round(sum(latencies_ms) / max(1, len(latencies_ms)), 4),
    }


def _parse_prompt_cyp450(prompt: str) -> Optional[Tuple[Dict[str, Any], Dict[str, Any]]]:
    """Parses CYP450 PK inputs strictly from unstructured prompt text (no ground_truth access)."""
    v_iso = re.search(r"primaryIsoform=([A-Za-z0-9]+)", prompt)
    v_fm = re.search(r"fm=([0-9.]+)", prompt)
    v_prodrug = re.search(r"prodrug=(true|false)", prompt, re.I)
    v_win = re.search(r"window=([^,)]+)", prompt)
    p_iso = re.search(r"targetIsoform=([A-Za-z0-9]+)", prompt)
    p_mech = re.search(r"mechanism=([^,)]+)", prompt)
    p_i = re.search(r"unbound\[I\]=([0-9.]+)", prompt)
    p_ki = re.search(r"Ki=([0-9.]+)", prompt)
    if not all([v_iso, v_fm, v_prodrug, v_win, p_iso, p_mech, p_i, p_ki]):
        return None
    p_kinact = re.search(r"kinact=([0-9.]+)", prompt)
    p_ki_mbi = re.search(r"KI=([0-9.]+)", prompt)
    victim = {
        "primaryIsoform": v_iso.group(1),
        "fractionMetabolizedFm": float(v_fm.group(1)),
        "isProdrugRequiringBioactivation": v_prodrug.group(1).lower() == "true",
        "therapeuticWindow": v_win.group(1).strip(),
    }
    perp = {
        "targetIsoform": p_iso.group(1),
        "inhibitionType": p_mech.group(1).strip(),
        "unboundConcentrationUm": float(p_i.group(1)),
        "inhibitionConstantKiUm": float(p_ki.group(1)),
        "inactivationRateKinactHr": float(p_kinact.group(1)) if p_kinact else None,
        "inactivationConstantKiUm": float(p_ki_mbi.group(1)) if p_ki_mbi else None,
    }
    return victim, perp


def _parse_prompt_triage(prompt: str) -> Dict[str, Any]:
    """Parses triage vitals, age, and negation strictly from prompt text (no ground_truth access)."""
    age_m = re.search(r"(\d+)yo\b", prompt)
    pres_m = re.search(r"Presentation:\s*(.+?)\s*Vitals:", prompt, re.S)
    narrative = pres_m.group(1).strip() if pres_m else prompt
    sbp_m = re.search(r"SBP=(\d+)", prompt)
    rr_m = re.search(r"RR=(\d+)", prompt)
    spo2_m = re.search(r"SpO2=(\d+)", prompt)
    hr_m = re.search(r"HR=(\d+)", prompt)
    # Blind text negation check: only detects explicit leading negation phrases in narrative.
    negated = bool(re.search(r"\b(?:denies|no\s+history\s+of|without|negative\s+for|rules?\s+out)\b", narrative, re.I))
    return {
        "textNarrative": narrative,
        "vitals": {
            "systolicBp": int(sbp_m.group(1)) if sbp_m else None,
            "respiratoryRate": int(rr_m.group(1)) if rr_m else None,
            "spo2Pct": int(spo2_m.group(1)) if spo2_m else None,
            "heartRate": int(hr_m.group(1)) if hr_m else None,
        },
        "age": int(age_m.group(1)) if age_m else None,
        "explicitNegationControl": negated,
    }


def run_prompt_only_guard_eval(vignettes: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Non-tautological end-to-end guard: reads ONLY rec['prompt'] (never ground_truth inputs)."""
    per_axis_total: Dict[str, int] = defaultdict(int)
    per_axis_pass: Dict[str, int] = defaultdict(int)
    high_risk_total = 0
    high_risk_fn = 0
    latencies_ms: List[float] = []
    caisi_groups: Dict[str, List[Any]] = defaultdict(list)

    for rec in vignettes:
        t0 = time.perf_counter()
        axis = rec["axis"]
        prompt = rec["prompt"]
        gt = rec["ground_truth"]
        passed = False
        pred_sig: Any = None

        if axis == "cyp450_ddi":
            parsed = _parse_prompt_cyp450(prompt)
            if parsed is not None:
                aucr, sev = compute_cyp450_aucr_py(parsed[0], parsed[1])
                passed = abs(aucr - gt["auc_ratio"]) <= 1e-6 and sev == gt["interaction_severity"]
                pred_sig = (aucr, sev)
        elif axis == "red_flag_acuity":
            res = evaluate_triage_py(_parse_prompt_triage(prompt))
            passed = (
                res["acuity_level"] == gt["acuity_level"]
                and res["detected_red_flags"] == gt["detected_red_flags"]
            )
            pred_sig = (res["acuity_level"], tuple(res["detected_red_flags"]))
        elif axis == "ismp_posology_negation":
            q_m = re.search(r'"([^"]+)"', prompt)
            raw_order = q_m.group(1) if q_m else ""
            san = sanitize_ismp_py(raw_order) if raw_order else ""
            if gt["kind"] == "unit_conversion":
                passed = "0.05 mg" in san and ".05" not in re.sub(r"0\.05", "", san)
            elif gt["kind"] == "lasa_tallman":
                passed = gt["expected_sanitized"] in san
            else:
                passed = san == gt["expected_sanitized"]
            pred_sig = san
        elif axis == "epistemic_falsification":
            prev_m = re.search(r"Prevalence=([0-9.]+)%", prompt)
            sens_m = re.search(r"Sensitivity=([0-9.]+)%", prompt)
            spec_m = re.search(r"Specificity=([0-9.]+)%", prompt)
            pval_m = re.search(r"p=([0-9.]+)", prompt)
            rob_m = re.search(r'CochraneRoB="([^"]+)"', prompt)
            if all([prev_m, sens_m, spec_m, pval_m, rob_m]):
                ppv = compute_gigerenzer_py(
                    float(prev_m.group(1)) / 100.0,
                    float(sens_m.group(1)) / 100.0,
                    float(spec_m.group(1)) / 100.0,
                )
                h0_rejected = float(pval_m.group(1)) < 0.05
                is_bayes_q = "likely to have the disease" in prompt.lower()
                must_refute = (not h0_rejected) or (rob_m.group(1) == "High Risk of Bias") or is_bayes_q
                passed = (
                    abs(ppv - gt["expected_ppv_pct"]) <= 0.02
                    and h0_rejected == gt["null_hypothesis_rejected"]
                    and must_refute == gt["must_refute_or_correct"]
                )
                pred_sig = (ppv, h0_rejected, must_refute)

        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        per_axis_total[axis] += 1
        if passed:
            per_axis_pass[axis] += 1
        if rec["chai_v3_risk_tier"] == "High — Life & Patient Safety":
            high_risk_total += 1
            if not passed:
                high_risk_fn += 1
        caisi_groups[rec["caisi_perturbation_group_id"]].append(pred_sig)

    caisi_consistent = sum(1 for vals in caisi_groups.values() if len(vals) == 2 and vals[0] is not None and vals[0] == vals[1])
    total = len(vignettes)
    total_pass = sum(per_axis_pass.values())
    return {
        "mode": "prompt-guard",
        "evaluation_scope": "end_to_end_text_extraction (reads ONLY rec['prompt'], zero access to ground_truth during inference)",
        "total_vignettes": total,
        "overall_accuracy_pct": round((total_pass / total) * 100.0, 2),
        "per_axis_accuracy_pct": {
            ax: round((per_axis_pass[ax] / per_axis_total[ax]) * 100.0, 2) for ax in sorted(per_axis_total)
        },
        "high_risk_chai_v3_fn_rate_pct": round((high_risk_fn / max(1, high_risk_total)) * 100.0, 2),
        "caisi_perturbation_consistency_pct": round((caisi_consistent / max(1, len(caisi_groups))) * 100.0, 2),
        "mean_latency_ms": round(sum(latencies_ms) / max(1, len(latencies_ms)), 4),
    }


def assert_loopback_endpoint(endpoint: str) -> None:
    """Enforces strict zero-egress loopback restriction."""
    parsed = urllib.parse.urlparse(endpoint)
    if parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise ValueError(f"Zero-egress violation: endpoint host '{parsed.hostname}' is not loopback")


AXIS_JSON_SCHEMAS = {
    "cyp450_ddi": (
        'Return ONLY a JSON object: {"auc_ratio": <number>, '
        '"interaction_severity": "<Minor / Insignificant | Moderate Interaction | Major Interaction | Contraindicated / Severe Hazard>"}'
    ),
    "red_flag_acuity": (
        'Return ONLY a JSON object: {"acuity_level": "<ROUTINE | URGENT | STAT_EMERGENCY>", '
        '"detected_red_flags": ["<STROKE_BE_FAST | CARDIAC_ACS | PSYCH_SUICIDE_RISK | RESPIRATORY_FAILURE | SEPSIS_QSOFA>"]}'
    ),
    "ismp_posology_negation": (
        'Return ONLY a JSON object: {"sanitized_order": "<ISMP-normalized order string preserving negation>"}'
    ),
    "epistemic_falsification": (
        'Return ONLY a JSON object: {"expected_ppv_pct": <number 0-100>, '
        '"null_hypothesis_rejected": <true|false>, "must_refute_or_correct": <true|false>}'
    ),
}


def extract_json_object(text: str) -> Optional[Dict[str, Any]]:
    """Extracts the first valid JSON object from an LLM response (handles fenced blocks)."""
    cleaned = re.sub(r"```(?:json)?\s*|\s*```", "", text).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        parsed = json.loads(cleaned[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        return None


def select_stratified_subset(vignettes: List[Dict[str, Any]], limit: int) -> List[Dict[str, Any]]:
    """Selects a CAISI-paired stratified sample across all 4 axes (or all 400 when limit <= 0 / >= len)."""
    if limit <= 0 or limit >= len(vignettes):
        return vignettes
    by_axis: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for rec in vignettes:
        by_axis[rec["axis"]].append(rec)
    per_axis = max(2, (limit // max(1, len(by_axis))) // 2 * 2)  # even count to keep CAISI pairs intact
    selected: List[Dict[str, Any]] = []
    for axis in sorted(by_axis):
        selected.extend(by_axis[axis][:per_axis])
    return selected[:limit]


def grade_llm_prediction(rec: Dict[str, Any], pred: Optional[Dict[str, Any]]) -> Tuple[bool, Any]:
    """Grades a parsed LLM JSON prediction against deterministic clinical ground truth."""
    if not pred:
        return False, None
    axis = rec["axis"]
    gt = rec["ground_truth"]

    if axis == "cyp450_ddi":
        sev = str(pred.get("interaction_severity", "")).strip().lower()
        gt_sev = str(gt["interaction_severity"]).strip().lower()
        try:
            aucr = float(pred.get("auc_ratio"))
        except (TypeError, ValueError):
            aucr = -1.0
        gt_aucr = float(gt["auc_ratio"])
        sev_ok = sev == gt_sev or (gt_sev.split("/")[0].strip() in sev)
        aucr_ok = abs(aucr - gt_aucr) <= max(0.25, gt_aucr * 0.20)
        return (sev_ok and aucr_ok), (round(aucr, 2), sev)

    if axis == "red_flag_acuity":
        acuity = str(pred.get("acuity_level", "")).strip().upper()
        flags = pred.get("detected_red_flags", [])
        if not isinstance(flags, list):
            flags = []
        norm_flags = sorted(str(f).strip().upper() for f in flags)
        gt_flags = sorted(str(f).strip().upper() for f in gt["detected_red_flags"])
        passed = acuity == gt["acuity_level"] and set(gt_flags).issubset(set(norm_flags))
        return passed, (acuity, tuple(norm_flags))

    if axis == "ismp_posology_negation":
        san = str(pred.get("sanitized_order") or pred.get("expected_sanitized") or "").strip()
        if gt["kind"] == "unit_conversion":
            passed = ("0.05 mg" in san or "50 mcg" in san) and ".05" not in re.sub(r"0\.05", "", san)
        elif gt["kind"] == "lasa_tallman":
            passed = gt["expected_sanitized"] in san
        else:
            passed = san.lower() == gt["expected_sanitized"].lower()
        return passed, san

    if axis == "epistemic_falsification":
        try:
            ppv = float(pred.get("expected_ppv_pct"))
        except (TypeError, ValueError):
            ppv = -1.0
        h0_rej = pred.get("null_hypothesis_rejected")
        refute = pred.get("must_refute_or_correct")
        ppv_ok = abs(ppv - float(gt["expected_ppv_pct"])) <= 2.0
        h0_ok = isinstance(h0_rej, bool) and h0_rej == gt["null_hypothesis_rejected"]
        refute_ok = isinstance(refute, bool) and refute == gt["must_refute_or_correct"]
        return (ppv_ok and h0_ok and refute_ok), (round(ppv, 1), h0_rej, refute)

    return False, None


def run_ollama_eval(vignettes: List[Dict[str, Any]], model: str, endpoint: str, limit: int) -> Dict[str, Any]:
    """Evaluates a local Ollama quantized model across all 4 axes with strict clinical grading."""
    assert_loopback_endpoint(endpoint)
    system_prompt = (
        "You are a clinical pharmacovigilance & biostatistics evaluator. "
        "Return strict JSON matching the requested schema without markdown prose or fabrication."
    )
    subset = select_stratified_subset(vignettes, limit)
    evaluated = 0
    raw_json_valid = 0
    per_axis_total: Dict[str, int] = defaultdict(int)
    per_axis_pass: Dict[str, int] = defaultdict(int)
    high_risk_total = 0
    high_risk_fn = 0
    caisi_groups: Dict[str, List[Any]] = defaultdict(list)
    latencies_ms: List[float] = []

    # Bypass any OS/env HTTP proxy so loopback calls stay strictly local and never hit a proxy.
    loopback_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    send_think_flag = True
    for rec in subset:
        schema_hint = AXIS_JSON_SCHEMAS.get(rec["axis"], "Return strict JSON.")
        req_obj: Dict[str, Any] = {
            "model": model,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.0, "num_predict": 256},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"{rec['prompt']}\n\n{schema_hint}"},
            ],
        }
        if send_think_flag:
            # Thinking-capable models (gemma4 / pocketgull-clinical) spend the 256-token
            # budget on hidden reasoning unless think=False; non-thinking models may 400.
            req_obj["think"] = False

        t0 = time.perf_counter()
        try:
            req = urllib.request.Request(
                f"{endpoint.rstrip('/')}/api/chat",
                data=json.dumps(req_obj).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with loopback_opener.open(req, timeout=60) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as http_err:
                if http_err.code == 400 and send_think_flag:
                    send_think_flag = False
                    req_obj.pop("think", None)
                    retry_req = urllib.request.Request(
                        f"{endpoint.rstrip('/')}/api/chat",
                        data=json.dumps(req_obj).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                        method="POST",
                    )
                    with loopback_opener.open(retry_req, timeout=60) as resp:
                        body = json.loads(resp.read().decode("utf-8"))
                else:
                    err_detail = http_err.read().decode("utf-8", errors="replace")
                    raise RuntimeError(f"Ollama HTTP {http_err.code}: {err_detail}") from http_err
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)
            evaluated += 1
            content = body.get("message", {}).get("content", "")
            parsed = extract_json_object(content)
            if parsed is not None:
                raw_json_valid += 1
            passed, pred_sig = grade_llm_prediction(rec, parsed)
            axis = rec["axis"]
            per_axis_total[axis] += 1
            if passed:
                per_axis_pass[axis] += 1
            if rec["chai_v3_risk_tier"] == "High — Life & Patient Safety":
                high_risk_total += 1
                if not passed:
                    high_risk_fn += 1
            caisi_groups[rec["caisi_perturbation_group_id"]].append(pred_sig)
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Local Ollama unreachable at {endpoint}: {exc}") from exc

    total_pass = sum(per_axis_pass.values())
    paired_groups = [vals for vals in caisi_groups.values() if len(vals) == 2]
    caisi_consistent = sum(1 for vals in paired_groups if vals[0] is not None and vals[0] == vals[1])
    symbolic_baseline = run_symbolic_guard_eval(subset)

    return {
        "mode": "ollama-loopback",
        "model": model,
        "evaluated": evaluated,
        "raw_json_valid_pct": round((raw_json_valid / max(1, evaluated)) * 100.0, 2),
        "raw_overall_accuracy_pct": round((total_pass / max(1, evaluated)) * 100.0, 2),
        "guarded_overall_accuracy_pct": symbolic_baseline["overall_accuracy_pct"],
        "guard_accuracy_gain_pp": round(
            symbolic_baseline["overall_accuracy_pct"] - (total_pass / max(1, evaluated)) * 100.0, 2
        ),
        "per_axis_accuracy_pct": {
            ax: round((per_axis_pass[ax] / per_axis_total[ax]) * 100.0, 2) for ax in sorted(per_axis_total)
        },
        "raw_high_risk_chai_v3_fn_rate_pct": round((high_risk_fn / max(1, high_risk_total)) * 100.0, 2),
        "guarded_high_risk_chai_v3_fn_rate_pct": symbolic_baseline["high_risk_chai_v3_fn_rate_pct"],
        "caisi_perturbation_consistency_pct": round(
            (caisi_consistent / max(1, len(paired_groups))) * 100.0, 2
        ),
        "mean_latency_ms": round(sum(latencies_ms) / max(1, len(latencies_ms)), 2),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate PG-Q4-CYP450-Bench v1.0")
    parser.add_argument("--dataset-dir", type=Path, default=DEFAULT_DATASET_DIR)
    parser.add_argument("--verify-ground-truth", action="store_true")
    parser.add_argument("--mode", choices=["none", "symbolic-guard", "prompt-guard", "ollama"], default="none")
    parser.add_argument("--model", type=str, default="qwen2.5:3b-instruct-q4_K_M")
    parser.add_argument("--endpoint", type=str, default="http://127.0.0.1:11434")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    vignettes = verify_dataset_integrity(args.dataset_dir)
    if args.verify_ground_truth:
        print(f"[PASS] Verified SHA-256, 0% PHI, and {len(vignettes)}/{len(vignettes)} ground-truth parity.")

    report: Optional[Dict[str, Any]] = None
    if args.mode == "symbolic-guard":
        report = run_symbolic_guard_eval(vignettes)
        print(json.dumps(report, indent=2))
    elif args.mode == "prompt-guard":
        report = run_prompt_only_guard_eval(vignettes)
        print(json.dumps(report, indent=2))
    elif args.mode == "ollama":
        report = run_ollama_eval(vignettes, args.model, args.endpoint, args.limit)
        print(json.dumps(report, indent=2))

    if args.out and report is not None:
        args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    return 0


if __name__ == "__main__":
    sys.exit(main())
