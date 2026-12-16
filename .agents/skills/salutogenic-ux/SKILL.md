---
name: salutogenic-ux
description: "Clinician Shift Burnout Shield, Antonovsky 3-Act Salutogenic Trajectory, RSNA CIE S 026:2018 mEDI < 10 lx dark-substrate ergonomics, and kintsugi offline edge resilience."
---

# Salutogenic Clinician UX & Shift Burnout Shield

## 1. Antonovsky's 3-Act Salutogenic Trajectory
Design every clinician-facing view to strengthen **Sense of Coherence** under acute shift pressure:
1. **Comprehensibility**: Immediate physiological orientation—clean hierarchy, zero decorative noise, aligned `font-variant-numeric: tabular-nums` vitals and timestamps.
2. **Manageability**: Actionable next steps within reach—minimum **44x44 CSS px** touch/pointer hitboxes (NN/g & WCAG 2.5.5), keyboard-first focus order, and zero dead-end modals.
3. **Meaningfulness**: Connect evidence cards directly to patient trajectory and shift handoff clarity without moralizing or patronizing copy.

## 2. Night-Shift Photobiology & Dark-Substrate Typography
- **RSNA & CIE S 026:2018 (`mEDI < 10 lx`)**: Reading-room and night-shift dark themes must avoid blue-spiked `#FFFFFF`-on-`#000000` glare that suppresses melatonin and induces halation fatigue.
- **Helmholtz Irradiation Compensation (`-3.75%`)**: Light glyphs on dark substrates appear perceptually thicker due to retinal irradiation. Apply calibrated variable weight compensation (`font-weight: 385` vs. `400` light-mode baseline) and subtle warm/neutral off-white foregrounds while maintaining WCAG AA/AAA contrast ratios.

## 3. Craft Mode Posture (`sprezzatura + ma + kintsugi`)
- **`sprezzatura` + `ma`**: Keep deep clinical engineering intact while stripping 40% of visual chrome, redundant badges, and self-congratulatory AI tooltips. Preserve generous spatial breathing room around high-acuity alerts so genuine warnings command instant attention.
- **`kintsugi` (Graceful Offline & Quota Degradation)**: When `Gemini Live` WebSockets drop, hospital Wi-Fi partitions, or cloud quotas return `429`, preserve 100% of clinician input state and degrade transparently to local `pocketgull-edge` / Chrome Built-in AI (`Prompt API`) with an honest, calm provenance indicator rather than a destructive error toast.
