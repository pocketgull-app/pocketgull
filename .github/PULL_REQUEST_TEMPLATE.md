## Description
<!-- Describe your changes in detail. Explain WHY you made the change. -->

## Changelog Entry
<!-- 
Please write a changelog-ready description using this format:
- **[Component / Subsystem] Feature Name (`relevant-file.ts`)**:
  - Details of what changed... 
-->
- **[ ]** 

## Type of change
<!-- Please delete options that are not relevant. -->
- [ ] Bug fix (`fix`)
- [ ] New feature (`feat`)
- [ ] Security fix (`security`)
- [ ] Refactoring (`refactor`)
- [ ] Documentation update (`docs`)
- [ ] Testing/CI update (`test`, `ci`)
- [ ] Clinical Intelligence & AI Prompting
- [ ] 3D Anatomical Spatial Lens (`GullRenderEngine` / WebGL2-WebGPU & shaders)
- [ ] Voice / Hardware Telemetry
- [ ] Companion App (Flutter / Dart)

## ☯️ Clinical Paradigms Touched
- [ ] 🔵 Western Allopathic
- [ ] 🟢 Eastern TCM (Traditional Chinese Medicine)
- [ ] 🟡 Ayurvedic Medicine

## Core Integration Checklist:
- [ ] My commit messages follow the Conventional Commits format (max 72 chars subject, imperative mood).
- [ ] My branch compiles with zero errors (`node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit`).
- [ ] I have performed a self-review of my own code.
- [ ] New and existing unit tests pass locally with my changes (`npm test`).
- [ ] I have run the local security audit (`npm run sentinel:audit`).

## Domain-Specific Quality Gates (Check all that apply):
### 🏥 Clinical AI & Safety
- [ ] **Safety Filters:** Verified `DANGEROUS_CONTENT` remains `OFF` for clinical text to prevent false-positive blocks on standard-of-care plans.
- [ ] **Evidence Literacy:** Clinical recommendations include demarcated evidence tiers (Level A/B/C) and Cochrane Risk of Bias considerations.
- [ ] **Skeptical Epistemology:** If computing p-values, findings where $p \ge 0.05$ trigger the `skepticalWarningNotice`.

### 🔒 Privacy & Data Sovereignty
- [ ] **FHIR R4:** Serialized patient data structures conform strictly to the FHIR R4 Bundle standard.
- [ ] **Logging Integrity:** No raw user inputs or un-sanitized PHI strings are passed to server loggers.
- [ ] **De-Identification:** New mock patient data adheres to HIPAA §164.514 Safe Harbor standards (or preserves historical luminaries).
- [ ] **CodeQL & Egress Guard:** Verified zero new SSRF, path traversal, or log injection vulnerabilities, and local Sentinel whitelists remain intact.

### 🎨 Dieter Rams UX & Accessibility
- [ ] **Functional Aesthetics:** Adheres to Dieter Rams principles ("Weniger, aber besser")—no unnecessary UI bloat or non-structural rounded badges (Zero-Pill UI standard).
- [ ] **Repo Hygiene:** No desktop `*.ttf` binaries under `public/`, `.label_cache/` files, or unoptimized `>2.5 MB` media assets introduced.
- [ ] **Fitts's Law:** All new touch targets and buttons are at least 44x44px.
- [ ] **WCAG & Neurodiversity:** UI changes maintain 7:1 contrast ratios and respect `prefers-reduced-motion` for animations.
