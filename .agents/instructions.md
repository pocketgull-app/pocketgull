# Pocket Gull Agentic Instructions

Guidance for AI agents operating inside the Pocket Gull workspace. See `.agents/AGENTS.md` for active engineering invariants and `docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md` for full specifications.

## Technical Stack
- **Frontend & SSR**: Angular 22 (Signals, standalone components, zoneless SSR), Express 5, Tailwind CSS, DirectCurves CSS.
- **State Store**: `PatientStateService` is the central reactive FHIR R4 source of truth.
- **3D & Spatial**: `GullRenderEngine` (direct WebGL2/WebGPU body map) paired with specialized Three.js Vesalian/cellular shaders (use `THREE.Timer`, not deprecated `THREE.Clock`).
- **AI Runtime**: Gemini 2.5 (`@google/adk`, `@google/genai`, Genkit), local Ollama/WebGPU sovereign models, Chrome Built-in AI fallbacks.
- **Sidecar & Companions**: FastAPI (`pocketgull_api`), Flutter/Riverpod (`pocketgull_flutter`, `companion-apps/*`), Tauri v2 (`src-tauri`), modular SDKs (`packages/*`).

## Workspace Boundaries & Scoping
- Execute Node/TypeScript commands relative to the active repository root (supports git worktrees cleanly).
- Execute Python sidecar tests using the project `.venv` inside `pocketgull_api`.
- Workspace plugins are scoped via `.agents/plugins.json`; workspace skills are scoped under `.agents/skills/` and `.agents/skills.json`.

## Development & Verification
- Use `afterNextRender` for DOM-dependent signal initializations and `100dvh` for mobile layouts.
- Access local dev via `http://localhost:4200` (not `0.0.0.0`) so browsers enforce COOP/COEP headers on a trusted origin.
- `fetchGeminiApiKey()` in `src/server.ts` falls back to `pocketgull_api/.env` and `.env.local` if root `.env.local` is absent.
- Verify work with portable commands:
  1. `node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit`
  2. `node node_modules/@angular/cli/bin/ng.js build`
  3. `node node_modules/vitest/vitest.mjs run --config vitest.config.ts`
  4. `npm run sentinel:audit && npm run observatory:audit`
