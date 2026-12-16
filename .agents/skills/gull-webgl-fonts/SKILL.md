---
name: gull-webgl-fonts
description: "GullRenderEngine Rust/wgpu-to-WASM source build pipeline, OSSF zero-binary repository hygiene, Zero-TTF web font invariant, and Louise Sloan 5:1 optotype legibility."
---

# GullRenderEngine WASM & Zero-TTF Font Pipeline

## 1. Source-Only Rust/WGSL to WebAssembly Pipeline
- **Zero `.wasm` Binaries in Git**: To uphold OSSF Scorecard `Binary-Artifacts` (`10/10`) and `repo-hygiene-guard.yml`, never commit compiled `.wasm` binaries into Git.
- **Deterministic Source Build**: Compile `packages/gull-render-rs` from Rust/WGSL source during build (`node scripts/build-rust-wasm.mjs`), emitting outputs to gitignored `public/wasm/gull-render-rs/` and `src/wasm/gull-render-rs/`.
- **CI Cache Completeness**: When caching Rust WASM builds in GitHub Actions, cache `packages/gull-render-rs/target`, `.cache/wasm-bindgen`, `public/wasm/gull-render-rs`, and `src/wasm/gull-render-rs` together so `isWasmUpToDate()` validates cleanly on cache hits.

## 2. Zero-TTF Web Asset Invariant & Typography Delivery
- **No `.ttf` Under `public/`**: Raw desktop `.ttf` binaries are prohibited in `public/` (`repo-hygiene-guard.yml` enforces a 2.5 MiB blob ceiling and zero `public/**/*.ttf`).
- **WOFF2 Core Subsets & CDN**: Serve compressed `.woff2` subsets fetched deterministically via `scripts/download-fonts.js` or `https://font.pocketgull.app` with immutable cache headers and graceful fallback metrics that eliminate Cumulative Layout Shift (`CLS < 0.02`).

## 3. Louise Sloan 5:1 Optotype & Canvas Legibility
- Maintain Louise Sloan **5:1 stroke-to-glyph optotype proportions** and device-pixel-ratio (`window.devicePixelRatio`) crispness across WebGPU/WebGL2 canvases and high-DPI diagnostic displays.
- Always provide deterministic 2D Canvas / DOM fallback rendering when headless CI browsers (`SwiftShader` / `Chromium`) lack hardware WebGPU adapters.
