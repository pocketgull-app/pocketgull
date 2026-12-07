# Pocket-Gull (Understory) — Architecture Quick Reference

> **Master Rules**: Active development, security, clinical safety, and verification invariants live in [`.agents/AGENTS.md`](.agents/AGENTS.md). Unabridged governance standards (RSNA mEDI, Five Eyes, IEEE P2933 TIPPSS, MSA §14.s/i, CASMI, OpenSSF Gold, Zero-Tofu typography, and DSRP/Oakley/Seligman cognitive standards) are archived in [`docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md`](docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md).

## Core Stack & Workspaces
- **Web App (`/`)**: Angular 22 (standalone components, Signals, zoneless SSR), Express 5 SSR, Tailwind CSS, DirectCurves zero-runtime CSS, `GullRenderEngine` (WebGL2/WebGPU) + specialized Three.js shaders.
- **AI & Grounding**: Google Gemini (`@google/genai`, `@google/adk`, Genkit), Sovereign local fleet (`pocketgull-clinical`, `pocketgull-edge`), Chrome Built-in AI with deterministic zero-flag fallbacks.
- **ML Sidecar (`pocketgull_api`)**: Python FastAPI, Pydantic v2, scikit-learn, XGBoost, ONNX Runtime.
- **Mobile, Wearables & Desktop**: `pocketgull_flutter`, `companion-apps/{patient_app,provider_app,avs_wear_app,avs-therapy}`, `src-tauri` (Rust/Tauri v2), and modular SDKs under `packages/*`.

## Key Architectural Patterns
- **Single Source of Truth**: `PatientStateService` holds transient/encrypted FHIR R4 patient state using Angular Signals; `ThemeService` and `PatientStateService` drive reactive UI state without manual RxJS subscription leaks.
- **Component Template Standard**: Standalone components use `input()` / `output()` / `computed()` signals, `afterNextRender` for DOM-only setup, semantic Tailwind tokens (`bg-surface`, `text-fg`), `tabular-nums font-mono` on vitals/metrics, and 44px+ hitboxes.
- **3-Act Salutogenic Trajectory**: Structure care-plan insights around Act I (metabolic bridge & baseline stepped-care), Act II (sleep/glymphatic protection & 0.1 Hz pacing), and Act III (somatosensory grounding & long-term resilience), honoring Antonovsky's Sense of Coherence.

## Everyday Commands (Workspace-Relative)
- **Dev / Build**: `npm run dev` | `node node_modules/@angular/cli/bin/ng.js build`
- **Typecheck / Test**: `node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit` | `npm test`
- **Audits**: `npm run sentinel:audit` | `npm run observatory:audit` | `npm run gcp:audit` | `npm run msa:audit` | `npm run docs:audit`
- **Playwright E2E**: Always invoke `setupE2ePage(page)` followed by `await enterDemoMode(page)` in `beforeEach`; use case-insensitive locators (`text=/.../i`).
