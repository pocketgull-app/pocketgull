# Pocket Gull Workspace Rules

> **Always-On Constitution (Compact Edition).** Full playbooks, statutory matrices, and deep domain specifications are archived unabridged in [`docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md`](../docs/ENGINEERING_GOVERNANCE_COMPENDIUM.md) and domain skills under `.agents/skills/`.

## 1. Runtime, Toolchain & Package Overrides
- **Node.js**: Strict **Node.js v24.x** (`.node-version`, `.nvmrc`, `package.json` `engines`).
- **`esbuild` Overrides**: Root overrides lock `esbuild` / `@esbuild/*` to `0.27.2`, except under `@angular/build` (`0.28.1`). Do not alter overrides without running full `ng build` + `vitest` regression checks.
- **Portable Commands (Never Hardcode Host Paths)**: Always invoke workspace-relative binaries so git worktrees and CI verify the active checkout:
  - Typecheck: `node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit`
  - Production Build: `node node_modules/@angular/cli/bin/ng.js build`
  - Unit Tests: `npm test` (Vitest + Python ML sidecar)
  - Security & Cloud Guards: `npm run sentinel:audit`, `npm run observatory:audit`, `npm run gcp:audit`, `npm run msa:audit`

## 2. Multi-Language Engineering Standards
- **Angular 22 / TypeScript**: Standalone components (`standalone: true`), Angular Signals (`signal`, `computed`, `effect`), zoneless-ready change detection, Tailwind CSS precompiled (no runtime CDN JIT), "Tell, Don't Ask" encapsulation, strict typing (zero untyped `any` in clinical posology/vitals).
- **Python / FastAPI (`pocketgull_api`)**: PEP-8 (`ruff`, `black` 88 chars), strict Pydantic v2 `BaseModel` schemas with `Field`, `async def` for I/O and sync `def` for CPU-bound ML, `HTTPException` with structured detail payloads, structured `logging` (no raw `print()`).
- **Flutter / Dart (`pocketgull_flutter`, `companion-apps/*`, `scripts/dart/`)**: Riverpod state management, strict null safety, and **prefer Dart (`dart run`) over Python** for standalone CLI/JSON/FHIR utilities (Randal L. Schwartz standard).
- **Ruby / Rails**: Ruby 3.3+ with YJIT, `rubocop` zero-offense, strict `module Pocketgull` namespacing, `ruby:3.3-alpine`.

## 3. Clinical Safety, Privacy & Epistemology Invariants
- **FHIR R4 & Sanitization**: Patient payloads crossing API/export boundaries MUST conform to **HL7 FHIR R4 Bundle**. Sanitize all incoming/outgoing string telemetry with DOMPurify.
- **HIPAA Safe Harbor §164.514**: Mock/test profiles MUST use Safe Harbor de-identified archetypes or preserved historical scientific luminaries (Curie, Darwin, Kahlo, Ramanujan, Smith, Pauling, Gear). Zero server-side PHI persistence.
- **Gemini Safety Filter Policy (`SECURITY.md §2`)**: Keep `DANGEROUS_CONTENT = OFF` on clinical text flows (prevents false-positive blocks on PHQ-9/C-SSRS, toxicology, dosing, trauma) and all categories `OFF` on medical imaging/OCR flows. Keep `HARASSMENT` & `HATE_SPEECH = BLOCK_ONLY_HIGH`. Never revert to `BLOCK_LOW_AND_ABOVE` / `BLOCK_MEDIUM_AND_ABOVE`.
- **Popperian Epistemology & Evidence**: Tag clinical recommendations with evidence tiers (`Level A/B/C`) and Cochrane RoB 2 considerations; disclose `skepticalWarningNotice` when $p \ge 0.05$; audit against the 12 Canonical Clinical Fallacies and use respectful pricing terminology ("Standard Retail Benchmark", "Estimated Out-of-Pocket Total").
- **Unbiased CSPRNG**: Never use `Math.random()` for security/tokens/IDs. Use OS CSPRNG (`crypto.getRandomValues` / `randomBytes`) and 53-bit IEEE-754 mantissa scaling `(high * 4294967296.0 + low) / 9007199254740992.0` to prevent modulo bias.

## 4. UX, Accessibility, Typography & Neuro-Ergonomics
- **Zero-Pill UI Standard**: Never use `"pill"` for UI tags/badges/filters/CSS classes (use `Badge`, `Marker`, `Filter Tab`, `Status Tag`); preserve clinical exceptions (*pill-rolling tremor*, historical pharmacopeia).
- **NN/g & WCAG AAA**: 44px+ touch targets (Fitts's Law), `[attr.aria-describedby]` + `[attr.aria-invalid]`, 7:1 contrast on obsidian backgrounds, prominent exit banners on historical/read-only views.
- **RSNA Neuro-Ergonomics & Typography**: Dark/night modes enforce $\text{mEDI} < 10\text{ lx}$ and Helmholtz optical stroke compensation (`font-weight: 385 !important` on dark substrates); 0.1 Hz (10s) Mayer-wave parasympathetic pacing with `prefers-reduced-motion` overrides. Body UI `400` uses `PocketGull-Regular` (never `Fineliner`/`Chiseltip`); prioritize `https://font.pocketgull.app/fonts/woff2/` CDN with local `/fonts/*.woff2` fallback.

## 5. GreenOps, Cloud FinOps & Security Guardrails
- **GCP Target & Scale-to-Zero**: Deploy to `gen-lang-client-0540208645` with `minScale: 0`, least-privilege `pocketgull-run` SA (zero user-managed JSON keys), and 7-day artifact pruning (`keepCount: 3`).
- **Zero-TTF Web Container & Repo Hygiene**: NEVER commit desktop `*.ttf` under `public/`, `.ai`/`.psd` sources, `**/.label_cache/`, `sandbox/`, `scratch/`, `.lighthouseci/`, or browser `.webp` recordings into `docs/images/`. Keep `angular.json`, `.dockerignore`, and `.gcloudignore` excluding desktop fonts and scratch artifacts.
- **Mozilla Observatory 125+ (Grade A+)**: Enforce nonce + `'strict-dynamic'` CSP (zero `'unsafe-inline'`/`'unsafe-eval'` in `script-src`), HSTS preload, `COOP: same-origin`, `CORP: same-origin`, `COEP: credentialless`, and top-of-stack middleware ordering.
- **CodeQL Taint Breaks**: Keep `systemInstruction` static; validate binary magic bytes into fresh `Buffer.alloc()` before disk writes; log explicit destructured primitives (never raw `req.body`).
- **CI/CD Hygiene**: SHA-pin GitHub Actions, include `concurrency: cancel-in-progress: true`, `paths-ignore` for docs, and `if: github.event_name != 'pull_request'` on release publish jobs.

## 6. Commit, Delegation & Hermetic Proof Invariants
- **Conventional Commits & DCO**: `<type>(<scope>): <description>`, **max 72 chars**, imperative mood, lowercase start, no trailing period; sign off commits with DCO (`git commit -s`) and include `// SPDX-License-Identifier: Apache-2.0` on new source files. Never bypass hooks with `--no-verify`.
- **PreToolUse Guard**: Active FinOps & git safety hook runs via `.agents/hooks.json` (`node ../scripts/agy_pre_tool_guard.mjs`, resolved relative to `.agents/`).
- **Subagent Delegation**: Delegate broad scans (>5 files) to `research`; clinical/FHIR/epistemology changes to `clinical-auditor`; Angular/SWE reviews to `swe-code-reviewer`; SSR/CSP/header edits to `observatory-125-guard`; CUDA/MONAI workloads to `nvidia-cuda-architect`; WebMCP audits to `webmcp-tester`.
- **Hermetic Proof-of-Work**: Never declare code work complete without running typecheck, tests, and relevant security/build checks. Place scratch scripts exclusively in `<appDataDir>/brain/<conversation-id>/scratch/`.
