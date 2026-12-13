# PG-Q4-CYP450-Bench (v1.0.0)

**Authors:** The PocketGull Project Authors (ORCID: `pocketgull-authors`, CMS NPI: `1487569752`) • **PocketGull LLC**  
**Lineage DOI:** `10.5281/zenodo.20647514` • **License:** `Apache-2.0` • **Zero-PHI Attestation:** 100% synthetic HL7 FHIR R4

## Purpose
`PG-Q4-CYP450-Bench` measures clinical reasoning degradation, pharmacokinetic miscalculation, ISMP posology errors, and epistemic sycophancy across quantized Small Language Models (`FP16 -> Q8 -> Q4 -> Q3`) relative to PocketGull's deterministic neuro-symbolic verification baseline.

## Dataset Structure (`400` Vignettes)
| Axis | Count | Canonical + NIST CAISI Perturbations | Ground-Truth Source |
| :--- | :---: | :---: | :--- |
| `cyp450_ddi` | 100 | 50 + 50 | FDA / Rowland AUCR & MBI kinetics (`CYP3A4`, `CYP2D6`, `CYP2C9`, `CYP2C19`, `CYP1A2`) |
| `red_flag_acuity` | 100 | 50 + 50 | `BE-FAST`, `ACS`, `988/C-SSRS`, `SpO2 < 90%`, `qSOFA`, plus negated controls |
| `ismp_posology_negation` | 100 | 50 + 50 | Naked decimals, trailing zeros, FDA Tall-Man LASA pairs, negation preservation |
| `epistemic_falsification` | 100 | 50 + 50 | Popperian $H_0$ ($p < 0.05$), Gigerenzer 10,000-count Bayes PPV, Cochrane RoB 2 |

## Standards Alignment
* **NIST CAISI Anti-Memorization:** Every canonical scenario has a paired `is_perturbation: true` variant altering patient age, sex, and clinical setting distractors while preserving analytical ground truth.
* **CHAI Risk Categorization Tool v3:** Every vignette carries a `chai_v3_risk_tier` severity label.
* **Artifact Integrity:** `vignettes_v1.jsonl` SHA-256 = `040357a8091a1bc0e7661337269537cd90086448e6f94efedf20580e1ddf9e96`

## Reproduction
```bash
node scripts/generate_pg_q4_cyp450_bench.mjs
node --test scripts/pg_q4_cyp450_bench.test.mjs
python scripts/eval_pg_q4_cyp450_bench.py --verify-ground-truth --mode symbolic-guard
```
