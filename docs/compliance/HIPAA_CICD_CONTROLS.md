# PocketGull CI/CD HIPAA Control Matrix (Zero-ePHI Control Plane)

## Architectural Boundary (45 CFR §164.308(b) Business Associate Contracts)

Standard GitHub-hosted Actions runners do **not** execute a HIPAA Business Associate Agreement (BAA). PocketGull therefore enforces a strict two-plane boundary:

1. **Zero-ePHI CI/CD Control Plane (GitHub Actions):** Builds, tests, scans, and deploys exclusively using synthetic / HIPAA Safe Harbor (§164.514) de-identified fixtures. Zero real patient data (ePHI) ever enters source control, test fixtures, CI logs, or Playwright artifacts.
2. **BAA-Covered Production Enclave (Google Cloud Platform):** All live ePHI processing, storage, audit logging, and secret management remain inside Google Cloud Platform (`gen-lang-client-0540208645`) under a signed Google Cloud BAA (Cloud Run gVisor enclave, Secret Manager, Cloud Healthcare API, Cloud Audit Logs).

---

## Automated Pipeline Controls

| HIPAA Citation | Control Objective | Enforced Implementation |
| :--- | :--- | :--- |
| **45 CFR §164.514(b)** | Safe Harbor De-Identification & Zero-ePHI CI Plane | `npm run hipaa:ci-guard` (`scripts/hipaa_zero_ephi_ci_guard.mjs`) + `npm run fhir:audit` (`scripts/fhir_conformance_guard.mjs`) scan fixtures, E2E suites, and FHIR bundles on every PR/push. |
| **45 CFR §164.308(a)(1)** | Risk Analysis & Change Management | Removed `scripts/**` and `public/**` from `ci.yml` `paths-ignore` so security guards and `.well-known` manifests cannot bypass CI. Critical prod CVEs fail CI (`npm audit --omit=dev --audit-level=critical`). |
| **45 CFR §164.312(a)(1)** | Access Control & Least Privilege | Keyless Google Cloud Workload Identity Federation (`google-github-actions/auth`), dedicated Cloud Run runtime SA (`pocketgull-run@...`), `disable-sudo: true` on non-apt CI/deploy jobs, and GitHub `production` Environment gate in `deploy.yml`. |
| **45 CFR §164.312(c)(1)** | Software & Artifact Integrity | Locked `npm ci` across both `ci.yml` and `deploy.yml`, immutable `@sha256:` container digest deployment, Binary Authorization (`--binary-authorization=default`), CycloneDX 1.6 SBOM artifact upload, and OpenSSF SLSA Build Provenance (`actions/attest-build-provenance`). |
| **45 CFR §164.312(e)(1)** | Transmission & Web Runtime Security | `npm run observatory:audit` (Mozilla HTTP Observatory 125+/100 Grade A+, HSTS preload, CSP3 strict-dynamic nonces), `npm run taint:scan`, and `npm run sentinel:audit` enforced in both `ci.yml` and `deploy.yml`. |

---

## Required Org-Level Governance Settings (Outside Git)

To complete full audit readiness alongside the automated workflow controls above, verify these 3 repository/cloud settings:

1. **GitHub Branch Protection (`main`):** Require PR review (2-person review for production changes), require signed commits (DCO + GPG/SSH), and require `security-and-lint` + `test-e2e` status checks before merge.
2. **GitHub Environment (`production`):** Configure required reviewers on the `production` environment referenced in `.github/workflows/deploy.yml` so production Cloud Run rollouts enforce separation of duties.
3. **6-Year Audit Evidence Retention (45 CFR §164.316(b)(2)):** GitHub Actions artifacts expire at 90 days max. Export signed deploy attestations and CycloneDX SBOMs to an immutable **GCS Bucket Lock (WORM)** bucket (`retentionPolicy >= 6 years`) inside your BAA-covered GCP project.
