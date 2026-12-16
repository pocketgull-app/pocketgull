---
name: issn-journal
description: "U.S. Library of Congress ISSN / ISSR serials governance for journal.pocketgull.com, cross-domain demarcation across pocketgull.app, pocketgull.com, and journal.pocketgull.com, IMRaD/Popperian H0 falsifiability, and scholarly craft-mode boundaries."
---

# Three-Domain Topology & Library of Congress ISSN Serials Standard

## 1. Canonical Three-Domain Demarcation
Keep clinical runtime, open enterprise commons, and archival scholarly monographs cleanly separated:
- **`pocketgull.app` (`pocketgull-app/pocketgull`)**: Interactive Clinical Care Engine (Angular 22 + Express 5 SSR on Cloud Run `us-central1`, Vertex AI + MedGemma, Cloud Healthcare FHIR R4/DICOM, `GullRenderEngine` WebGPU/WASM). Governed under **FDA 21 CFR §520(o) Non-Device CDS** and **Google Cloud HIPAA BAA (`HIPAA_BAA_STRICT`)**.
- **`pocketgull.com` (`pocketgull-com`)**: Enterprise Portal & Open Salutogenic Case Studies Commons (Astro / TypeScript). Public Zero-ePHI tier hosting de-identified clinical archetypes (`Curie`, `Darwin`, `Kahlo`, `Nantucket`), enterprise documentation, and `/art/*` visual assets.
- **`journal.pocketgull.com`**: *PocketGull Journal of Salutogenic Medicine & Systems Biology* — Diamond Open-Access continuous scholarly serial governed by **U.S. Library of Congress ISSN** and **ICMJE** standards.

## 2. Six Library of Congress ISSN / ISSR Serial Invariants (`npm run issn:verify`)
1. **Masthead & Key Title**: Must state `PocketGull Journal of Salutogenic Medicine & Systems Biology` with `ISSN: Pending (U.S. Library of Congress)` (or assigned ISSN); restrict `font-brand` strictly to the `PocketGull` wordmark.
2. **Bibliographic Enumeration**: Complete metadata tuple (`volume`, `issue`, `PG-YYYY-####` `articleNumber`, Zenodo/Crossref `doi`, and 4-stage chronology `received -> revised -> accepted -> publishedOnline`).
3. **IMRaD & Popperian Falsifiability**: 4-part structured abstracts (`Background`, `Methods`, `Results`, `Conclusions`), `>= 3` MeSH descriptors, formal Popperian hypothesis cards ($H_0$, $H_1$, test statistics, $p$-values, Bayes Factors $BF_{10}$), 100% mathematical parity between Abstract and Table 1 endpoints, and FDA Boxed Warning surveillance where applicable.
4. **Impressum & Safe Harbor**: Publisher `PocketGull LLC, Portland, OR, USA`, verified ORCID, `dpo@pocketgull.app`, IRB/ethics attestation, and HIPAA §164.514(b)(2) Safe Harbor de-identification.
5. **Uninterrupted Scholarly Sequence**: Keep `Abstract -> Hypothesis -> IMRaD -> Tables -> References -> Disclosures -> Peer Review` free of interactive HUDs, glyph loupes, or pacer widgets (which belong in the Scriptorium or on `pocketgull.app`).
6. **Cross-Domain Routing Hygiene**: Never 301-clobber `journal.pocketgull.com` into apex `pocketgull.com`; keep `journal.pocketgull.com` and `pocketgull.com` whitelisted in `pocketgull.app` CSP (`img-src`, `connect-src`, `frame-src`) and CORS/WebSocket origin sets.

## 3. Craft Mode Posture Across the Three Domains
- **`pocketgull.app` Clinical Core**: `pilpul + shokunin + gemba` (strict misfire ban on `wabi-sabi`, `duende`, `ostranenie`); **Salutogenic UI**: `sprezzatura + ma + kintsugi`.
- **`pocketgull.com` Enterprise & Commons**: `sprezzatura + ma + duende` permitted on mission/editorial prose; `gemba + shokunin` required on FHIR R4 case-study data cards and FTC/FDA §520(o) notices.
- **`journal.pocketgull.com` ISSN Monographs**: `pilpul + gemba + ma` — ruthless endpoint/table verification and restrained academic negative space; **misfire ban** on `duende` or `wabi-sabi` inside statistical results, abstracts, or Popperian $H_0/BF_{10}$ cards.
