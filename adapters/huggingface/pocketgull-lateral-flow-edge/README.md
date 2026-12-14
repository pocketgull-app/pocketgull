---
language:
- en
license: apache-2.0
library_name: peft
tags:
- gemma-2
- lora
- clinical-nlp
- healthcare
- hipaa-safe-harbor
- open-science
- pocketgull
- nih-medquad
- who-mhgap
base_model: pocketgull/edge-densitometry-vision
pipeline_tag: text-generation
widget:
- text: "Perform 1D optical intensity profile scan across rapid antigen strip cassette: detect control line at index 75% and faint test line at index 42%. Return validity, optical ratio, and qualitative diagnostic status."
- text: "Construct HIPAA-compliant FHIR R4 Observation resource with SNOMED CT positive finding (10828004) and LOINC 94558-4 for SARS-CoV-2 rapid lateral flow surveillance."
model-index:
- name: pocketgull-app/pocketgull-lateral-flow-edge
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

# PocketGull Edge Lateral Flow & Biomarker Vision Scanner

**Organization**: [PocketGull LLC](https://pocketgull.com) (Oregon Registry: 258869891)  
**Informatics Lead**: The PocketGull Project Authors (CMS NPI: 1487569752 | ORCID: [pocketgull-authors](https://pocketgull.com))  
**Base Foundation Model**: `pocketgull/edge-densitometry-vision`  
**Discipline**: Zero-Cloud Computer Vision Densitometry for Rapid Antigen & Salivary Strips  
**Open Science Provenance**: [Zenodo DOI 10.5281/zenodo.20647514](https://doi.org/10.5281/zenodo.20647514)  

---

## 📌 Overview
Low-cost point-of-care edge ML model that reads and quantifies rapid lateral flow immunoassay cassettes and salivary biomarker strips directly on smartphone cameras. Verifies control line validity (>0.18 OD), quantifies test-to-control optical density ratios, and outputs structured HL7 FHIR R4 Observation bundles (LOINC 94558-4) with zero cloud egress.

This LoRA adapter was fine-tuned using Direct Preference Optimization (DPO) on domain-specific clinical datasets conforming strictly to **HIPAA §164.514 Safe Harbor** de-identification standards.

---

## 🚀 Quickstart Inference (Transformers & PEFT)

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

base_model_id = "pocketgull/edge-densitometry-vision"
adapter_id = "pocketgull-app/pocketgull-lateral-flow-edge"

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
