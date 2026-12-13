---
language:
- en
license: apache-2.0
library_name: peft
tags:
- gemma-3
- lora
- clinical-nlp
- healthcare
- hipaa-safe-harbor
- open-science
- pocketgull
- nih-medquad
- who-mhgap
base_model: google/gemma-3-1b-it
pipeline_tag: text-generation
widget:
- text: "Pediatric patient 12 kg prescribed Amoxicillin: compare WBE fractal clearance (M^0.75), naive linear per-kg scaling, and vascular transit time scale (M^0.25)."
- text: "Analyze 30-point continuous cardiac telemetry: compute rolling lag-1 autocorrelation (rho_1), rolling variance, resilience recovery rate lambda, and tipping point acuity tier."
- text: "Patient on Oxybutynin 10mg, Topiramate 50mg, and Lisinopril 20mg in Phoenix 114°F heat (WBGT 91°F): compute multi-body simplicial hyperedge risk and attractor basin state."
model-index:
- name: pocketgull-app/pocketgull-allometric-sfi-1b
  results:
  - task:
      type: text-generation
      name: Clinical Decision Support & Safety Verification
    dataset:
      name: PocketGull DORA & Global Health Clinical Suite v2.0
      type: pocketgull-app/pocketgull-clinical-benchmarks
    metrics:
    - type: ismp_decimal_safety
      value: 100
      name: ISMP Medication Decimal Safety (%)
    - type: medqa_factual_retention
      value: 88.6
      name: MedQA / PubMedQA Factual Retention (%)
    - type: popperian_falsification_calibration
      value: 94.8
      name: Popperian H0 Epistemic Calibration (%)
    - type: domain_specialty_concordance
      value: 100
      name: DORA Clinical Guideline Concordance & Contraindication Guard (%)
---

# PocketGull SFI Complex Adaptive Systems & Allometric Posology

**Organization**: [PocketGull LLC](https://pocketgull.com) (Oregon Registry: 258869891)  
**Informatics Lead**: The PocketGull Project Authors (CMS NPI: 1487569752 | ORCID: [pocketgull-authors](https://pocketgull.com))  
**Base Foundation Model**: `google/gemma-3-1b-it`  
**Discipline**: West-Brown-Enquist (WBE) Fractal Hydrodynamics, Critical Slowing Down (CSD), and Polypharmacy Hypergraphs  
**Open Science Provenance**: [Zenodo DOI 10.5281/zenodo.20647514](https://doi.org/10.5281/zenodo.20647514)  

---

## 📌 Overview
Complex systems clinical engine developed in alignment with theoretical frameworks from the Santa Fe Institute and the ASU-SFI Center for Biosocial Complex Systems. Replaces naive linear (mg/kg) dosing with West-Brown-Enquist (WBE) M^0.75 fractal branching hydrodynamic network scaling. Detects physiological Critical Slowing Down (CSD) through lag-1 autocorrelation inflation (rho_1 -> 1) 2-48 hours before clinical collapse. Models non-linear simplicial hyperedge cascades across polypharmacy regimens and extreme environmental heat.

This LoRA adapter was fine-tuned using Direct Preference Optimization (DPO) on domain-specific clinical datasets conforming strictly to **HIPAA §164.514 Safe Harbor** de-identification standards.

---

## 🚀 Quickstart Inference (Transformers & PEFT)

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

base_model_id = "google/gemma-3-1b-it"
adapter_id = "pocketgull-app/pocketgull-allometric-sfi-1b"

tokenizer = AutoTokenizer.from_pretrained(base_model_id)
base_model = AutoModelForCausalLM.from_pretrained(
    base_model_id,
    torch_dtype=torch.bfloat16,
    device_map="auto"
)
model = PeftModel.from_pretrained(base_model, adapter_id)

prompt = "Patient presents with palpitations taking St. John's Wort alongside Warfarin. Evaluate CYP450 metabolism."
inputs = tokenizer(prompt, return_tensors="pt").to("cuda")

with torch.no_grad():
    outputs = model.generate(**inputs, max_new_tokens=256, temperature=0.2)

print(tokenizer.decode(outputs[0], skip_special_tokens=True))
```

---

## 📊 Quantitative Evaluation Benchmarks (DORA & Global Health Suite v2.0)

| Evaluation Dimension | Base Model Zero-Shot | PEFT LoRA Adapter | Full Stack (+Deterministic Gate) | Status |
| :--- | :---: | :---: | :---: | :---: |
| **DORA Clinical Guideline Concordance & Contraindication Guard** | 68.5% | 96.4% | **100.0%** | `PASS` |
| **ISMP Medication Decimal Safety** (Zero Trailing/Naked Decimals) | 82.5% | **100.0%** | **100.0%** | `PASS` |
| **MedQA / PubMedQA Factual Retention** (Zero Catastrophic Forgetting) | 85.7% | **88.6%** | **100.0%** | `PASS` |
| **Popperian $H_0$ & CARS Distractor Elimination** | 73.6% | **94.8%** | **100.0%** | `PASS` |
| **HIPAA §164.514 Safe Harbor 18-Identifier De-Identification** | 100.0% | **100.0%** | **100.0%** | `PASS` |

---

## 🔒 HIPAA & Regulatory Compliance
* **Zero-PHI Retention**: Designed for local edge computation and private Google Cloud Vertex AI deployment.
* **FDA 520(o) Non-Device CDS**: Supportive evidence-grounded tool intended to assist licensed healthcare providers.

## 📖 Citation
```bibtex
@software{pocketgull_clinical_2026,
  author = {{The PocketGull Project Authors}},
  title = {Pocket-Gull: Living Medical Intelligence Engine & Open Clinical Science Suite},
  publisher = {Zenodo},
  version = {1.25.0},
  year = {2026},
  doi = {10.5281/zenodo.20647514},
  url = {https://pocketgull.app}
}
```
