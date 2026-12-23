# Pocket-Gull Active Workspace Rules

Concise, always-on invariants for human and agent contributors. Deep domain specifications load on demand via progressive-disclosure skills under `.agents/skills/` and the full reference archive in `docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md`.

## 1. Runtime, Build & Commit Discipline
- **Node.js & TypeScript**: Require **Node.js 24.x**. Invoke project binaries explicitly (`node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit` and `node node_modules/@angular/cli/bin/ng.js build`). Keep `esbuild` workspace overrides intact.
- **Conventional Commits (`<= 72` chars)**: Subject line MUST match `<type>(<scope>): <lowercase imperative description>` with no trailing period and maximum **72 characters** (enforced by `.husky/commit-msg`).
- **Repository & Author Hygiene**: Never commit hardcoded workstation paths, API keys, pre-compiled `.wasm` binaries, or desktop `.ttf` fonts under `public/`. Use institutional attribution (`The PocketGull Project Authors` / `PocketGull LLC`).

## 2. SCOPE Proportionate Escalation & Domain Misfire Guardrails
Run `npm run scope:triage` (or `node scripts/pocketgull_scope_guard.mjs --staged`) to scale review intensity by **Change Risk × Alignment Need** and emit a 4-line **Oversight Record (OSR)**:

- **Clinical Safety, FHIR R4 & Zero-ePHI Core (`Risk: HIGH`)**:
  - Applies to `PatientStateService`, FHIR R4 serialization, `pocketgull_api/` (SpO2 / ML classifiers), HIPAA §164.514 Safe Harbor de-identification, `src/server.ts`, `server.js`, and `.github/workflows/`.
  - **Required Posture**: `pilpul` (adversarial boundary/race cross-examination) + `shokunin` (deterministic edge-case tests) + `gemba` (observed evidence). Cap Agent-Dev Loops at `<= 150` lines.
  - **Hard Misfire Ban**: Never apply aesthetic-imperfection or rhetorical modes (`wabi-sabi`, `duende`, `ostranenie`) to clinical thresholds, medication safety, FHIR schemas, authentication, or HIPAA scrubbing.
  - **FDA 520(o) Boundary**: PocketGull provides Non-Device Clinical Decision Support for licensed clinicians—never claim autonomous patient diagnosis or physician replacement.
- **Cross-Surface Contracts (`Alignment: HIGH`)**:
  - Changes spanning OpenAPI `contracts/`, Angular `src/`, `pocketgull_api/`, `pocketgull_flutter/`, `companion-apps/`, or `src-tauri/` require `nemawashi` contract alignment before code generation.
- **Clinician Burnout Shield & Salutogenic UI (`Alignment: LOW-MED`)**:
  - Apply `sprezzatura + ma` (strip chrome, generous negative space, `tabular-nums` vitals, 44px+ hitboxes, RSNA `mEDI < 10 lx`) and `kintsugi` (zero-data-loss offline fallback to `pocketgull-edge` / Chrome Built-in AI when live streams drop).
  - **Zero-White Glare & 3D Monk Skin Tone Standard**: Avoid stark `#FFFFFF` / `0xffffff` / `bg-white` across UI controls and 3D meshes; standardize 3D anatomical models via `BodyMeshFactoryService.standardizeAnatomicalAlbedo()` onto the 10-point Monk Skin Tone scale (default MST-6 warm bronze `0xa07e56`) and warm anatomical vellum bone (`0xd9cdb4`). Keep subagents on `Model: 'inherit'` (never downgrade to default white/Hydrogen tiers unless `browser` requires `'flash'`).

## 3. On-Demand Progressive-Disclosure Skills (`.agents/skills/`)
- **`codebook`**: 20 orthogonal operating modes (`gemba`, `tachles`, `pilpul`, `nemawashi`, `ostranenie`, `mise`, `fortel`, `bricolage`, `shokunin`, `via negativa`, `sprezzatura`, `ma`, `duende`, `wabi-sabi`, `kintsugi`, `kairos`, `shoshin`, `zanshin`, `omotenashi`, `scope`) and 5 micro-prompts.
- **`fhir-hipaa`**: FHIR R4 Bundle conformance, DOMPurify sanitization, HIPAA Safe Harbor demographic archetypes, and Zero-ePHI CI gates.
- **`clinical-cds`**: FDA 520(o) Non-Device CDS boundaries, `SECURITY.md §2` Gemini Safety Filter policy, and `pocketgull_api` FastAPI/Pydantic v2 ML standards.
- **`salutogenic-ux`**: 3-Act Salutogenic Trajectory, Shift Burnout Shield, RSNA CIE S 026:2018 `mEDI < 10 lx` & Helmholtz dark-substrate typography, and `kintsugi` edge fallbacks.
- **`gull-webgl-fonts`**: `GullRenderEngine` Rust-to-WASM source build (`scripts/build-rust-wasm.mjs`), Zero-TTF web asset rule, and Louise Sloan 5:1 optotype scaling.
- **`issn-journal`**: Three-domain topology (`pocketgull.app`, `pocketgull.com`, `journal.pocketgull.com`), U.S. Library of Congress ISSN serial invariants, and Popperian $H_0/BF_{10}$ monograph boundaries.
