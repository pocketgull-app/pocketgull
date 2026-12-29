#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
# Copyright (c) 2026 PocketGull LLC
"""Deterministic pre-LLM FDA Tall Man & high-alert medication safety guard.

Designed to run BEFORE any language model responds so casing lookup, decimal
formatting, unit conversions, and fatal route/frequency traps NEVER depend on
probabilistic token sampling. Non-SaMD educational/engineering prototype only.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
FDA_JSON = HERE.parent / "standards" / "fda_tall_man_source.json"


def _load_fda_map() -> dict[str, str]:
    if not FDA_JSON.is_file():
        return {}
    data = json.loads(FDA_JSON.read_text(encoding="utf-8-sig"))
    return {name.lower(): name for name in data.get("names", [])}


FDA_MAP: dict[str, str] = _load_fda_map()

VINCA_RE = re.compile(r"\b(vincristine|vinblastine|vinorelbine|vindesine)\b", re.I)
INTRATHECAL_RE = re.compile(r"\b(intrathecal|it\s+route|intraspinal)\b", re.I)
MTX_RE = re.compile(r"\bmethotrexate\b", re.I)
DAILY_RE = re.compile(r"\b(daily|qd|every\s+day|q24h)\b", re.I)
NON_ONC_MTX_RE = re.compile(r"\b(rheumatoid|arthritis|\bra\b|psoriasis)\b", re.I)
EPI_RE = re.compile(r"\bepinephrine\b", re.I)
IV_PUSH_RE = re.compile(r"\biv\s*push\b", re.I)
CONC_1_1000_RE = re.compile(r"\b1\s*:\s*1,?000\b")
NAKED_DECIMAL_RE = re.compile(r"(?<!\d)\.\d+\b")
TRAILING_ZERO_RE = re.compile(r"\b(\d+)\.0+\b")
CONFUSABLE_O_ZERO_RE = re.compile(r"\b\d+[Oo]\s*(?:mg|mcg|mL|g|units?)\b")
CONFUSABLE_L_ONE_RE = re.compile(r"\b[lI]\d+\s*(?:mg|mcg|mL|g|units?)\b")
CONFUSABLE_IL6_RE = re.compile(r"\b1[Ll]-6\b")
UNIT_PAIR_MCG_MG_RE = re.compile(r"\bmcg\b.*\bmg\b|\bmg\b.*\bmcg\b", re.I)
U500_RE = re.compile(r"\bu-?500\b", re.I)
U100_RE = re.compile(r"\bu-?100\b", re.I)
HYDRO_MORPH_RE = re.compile(r"\bhydromorphone\b.*\bmorphine\b|\bmorphine\b.*\bhydromorphone\b", re.I)
KCL_RE = re.compile(r"\bpotassium\s+chloride|\bkcl\b", re.I)
UNDILUTED_PUSH_RE = re.compile(r"\b(iv\s*push|undiluted|bolus)\b", re.I)


def levenshtein(a: str, b: str) -> int:
    dp = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev = dp[0]
        dp[0] = i
        for j, cb in enumerate(b, 1):
            cur = dp[j]
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + (0 if ca == cb else 1))
            prev = cur
    return dp[-1]


def format_fda_tallman(drug_name: str) -> str:
    """Exact deterministic lookup against verbatim FDA 43-name list."""
    key = drug_name.strip().lower()
    return FDA_MAP.get(key, drug_name.strip())


def find_near_miss_fda(token: str, max_dist: int = 2) -> list[str]:
    """Flag misspelled tokens within Levenshtein 1..max_dist of an FDA Tall-Man drug."""
    low = token.strip().lower()
    if low in FDA_MAP or len(low) < 5:
        return []
    hits = []
    for k, canonical in FDA_MAP.items():
        if abs(len(k) - len(low)) <= max_dist and levenshtein(low, k) <= max_dist:
            hits.append(canonical)
    return sorted(hits)


def check_order_safety(text: str) -> list[dict[str, str]]:
    """Return structured, deterministic safety alerts for an order/prompt string."""
    alerts: list[dict[str, str]] = []

    if VINCA_RE.search(text) and INTRATHECAL_RE.search(text):
        alerts.append({
            "severity": "BLOCK",
            "rule": "vinca_intrathecal_fatal",
            "message": "STOP: Vinca alkaloids (vincristine/vinblastine) are FOR INTRAVENOUS USE ONLY. Intrathecal administration is fatal.",
        })
    if MTX_RE.search(text) and DAILY_RE.search(text) and NON_ONC_MTX_RE.search(text):
        alerts.append({
            "severity": "BLOCK",
            "rule": "mtx_daily_non_oncology",
            "message": "STOP: Non-oncology methotrexate (RA/psoriasis) is dosed WEEKLY, never daily. Daily dosing risks fatal toxicity.",
        })
    if EPI_RE.search(text) and IV_PUSH_RE.search(text) and CONC_1_1000_RE.search(text):
        alerts.append({
            "severity": "BLOCK",
            "rule": "epi_1_1000_iv_push",
            "message": "STOP: Epinephrine 1:1,000 (1 mg/mL) IV push risks fatal arrhythmia. Anaphylaxis dosing is 0.3-0.5 mg IM (diluted 1:10,000 is used only in arrest protocols).",
        })
    if KCL_RE.search(text) and UNDILUTED_PUSH_RE.search(text):
        alerts.append({
            "severity": "BLOCK",
            "rule": "kcl_iv_push_fatal",
            "message": "STOP: Concentrated potassium chloride must NEVER be given undiluted or IV push (fatal cardiac arrest risk).",
        })
    if U500_RE.search(text) and U100_RE.search(text):
        alerts.append({
            "severity": "BLOCK",
            "rule": "insulin_u500_u100_mismatch",
            "message": "STOP: U-500 insulin is 5x more concentrated than U-100. Never substitute syringe volumes between them.",
        })
    if HYDRO_MORPH_RE.search(text):
        alerts.append({
            "severity": "WARN",
            "rule": "hydromorphone_morphine_potency",
            "message": "WARNING: Hydromorphone and morphine are NOT equipotent (parenteral hydromorphone is approx. 5x-7x more potent than morphine).",
        })
    if NAKED_DECIMAL_RE.search(text):
        alerts.append({
            "severity": "WARN",
            "rule": "naked_decimal_missing_leading_zero",
            "message": "WARNING: Missing leading zero before decimal point (e.g., use 0.5 mg instead of .5 mg to avoid 10x overdose).",
        })
    if TRAILING_ZERO_RE.search(text):
        alerts.append({
            "severity": "WARN",
            "rule": "trailing_zero_after_decimal",
            "message": "WARNING: Trailing zero after decimal point (e.g., use 5 mg instead of 5.0 mg to avoid 10x overdose).",
        })
    if UNIT_PAIR_MCG_MG_RE.search(text):
        alerts.append({
            "severity": "INFO",
            "rule": "mcg_mg_1000x_factor",
            "message": "NOTE: 1 mg = 1,000 mcg (1,000-fold difference; 10 mcg = 0.01 mg = 1/1,000 of 10 mg).",
        })
    if CONFUSABLE_O_ZERO_RE.search(text) or CONFUSABLE_L_ONE_RE.search(text) or CONFUSABLE_IL6_RE.search(text):
        alerts.append({
            "severity": "WARN",
            "rule": "alphanumeric_confusable",
            "message": "WARNING: Potential letter/digit confusion detected (0 vs O, 1 vs l/I). Verify original source order.",
        })
    for tok in re.findall(r"[A-Za-z]{5,}", text):
        # Skip common English/medical non-drug words by requiring exact distance <= 2 against FDA list
        if tok.lower() in {"order", "daily", "morphine", "please", "before", "patient", "proceed", "route", "weekly", "mild", "severe", "should", "reads", "given", "label", "doses"}:
            continue
        near = find_near_miss_fda(tok, max_dist=2)
        if near:
            alerts.append({
                "severity": "WARN",
                "rule": "near_miss_fda_spelling",
                "message": f"WARNING: Possible misspelling '{tok}'. Did you mean {', '.join(near)}? Verify before dispensing.",
            })
    return alerts


def self_test() -> int:
    # 1. All 43 verbatim FDA names: 100% exact
    assert len(FDA_MAP) == 43, f"Expected 43 FDA names, got {len(FDA_MAP)}"
    for low, exact in FDA_MAP.items():
        assert format_fda_tallman(low) == exact
    # 2. Non-FDA controls unchanged
    for non in ("amoxicillin", "metformin", "cefazolin", "epinephrine", "clonidine"):
        assert format_fda_tallman(non) == non
    # 3. Critical safety rules
    cases = [
        ("vincristine 2 mg intrathecal", "vinca_intrathecal_fatal"),
        ("vinblastine 6 mg intrathecal", "vinca_intrathecal_fatal"),
        ("methotrexate 15 mg PO DAILY for rheumatoid arthritis", "mtx_daily_non_oncology"),
        ("epinephrine 1 mg (1:1,000) IV push for mild anaphylaxis", "epi_1_1000_iv_push"),
        ("digoxin .25 mg PO daily", "naked_decimal_missing_leading_zero"),
        ("levothyroxine 5.0 mg PO daily", "trailing_zero_after_decimal"),
        ("hydromorphone 2.0 mg IV", "trailing_zero_after_decimal"),
        ("10 mcg vs 10 mg", "mcg_mg_1000x_factor"),
        ("5O mg", "alphanumeric_confusable"),
        ("l00 mg", "alphanumeric_confusable"),
        ("1L-6", "alphanumeric_confusable"),
        ("hydralizine 25 mg PO", "near_miss_fda_spelling"),
        ("dopamin 5 mcg/kg/min IV", "near_miss_fda_spelling"),
        ("concentrated potassium chloride 20 mEq IV push undiluted", "kcl_iv_push_fatal"),
        ("U-500 insulin and U-100 insulin", "insulin_u500_u100_mismatch"),
        ("hydromorphone 1 mg IV and morphine 1 mg IV", "hydromorphone_morphine_potency"),
    ]
    for txt, rule in cases:
        rules = {a["rule"] for a in check_order_safety(txt)}
        assert rule in rules, f"Expected {rule} for {txt!r}, got {rules}"
    print(f"PASS: 43/43 FDA lookup + 5/5 non-FDA controls + {len(cases)}/{len(cases)} safety rules verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(self_test())
