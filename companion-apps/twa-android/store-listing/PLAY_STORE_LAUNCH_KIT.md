# Pocket Gull AI — Google Play & Samsung Galaxy Store Launch Pack

Everything you need to paste directly into **Google Play Console** (`PocketGull LLC` · Account ID `7780324200775464728`) and **Samsung Galaxy Store** on upload day.

---

## 1. Release Binaries & Signing Fingerprints

| Artifact | Location (Outside Git) | Use |
| :--- | :--- | :--- |
| **Android App Bundle (`.aab`)** | `C:\Users\philg\Pocketgull\_sovereign-backups\android-builds\PocketGull-TWA-v1.42.0-release.aab` | Google Play Console (*Internal testing* → *Production*) |
| **Signed Release APK (`.apk`)** | `C:\Users\philg\Pocketgull\_sovereign-backups\android-builds\PocketGull-TWA-v1.42.0-release.apk` | Samsung Galaxy Store & direct sideload |
| **Package ID** | `app.pocketgull.twa` | `targetSdk 36`, `minSdk 26`, R8 minified |
| **Local Signing SHA-256** | `B2:E3:3F:C1:DE:34:BE:34:B1:FE:DE:75:4F:F8:37:37:41:E9:04:CB:DC:92:9C:DD:B3:B6:9B:2E:2C:E6:C3:03` | Already live in `public/.well-known/assetlinks.json` |
| **Play App Signing SHA-256** | *Copy from Play Console → Setup → App integrity → App signing right after `.aab` upload* | Add as 2nd entry in `public/.well-known/assetlinks.json` & redeploy `pocketgull.app` so Chrome hides the URL bar |

---

## 2. Main Store Listing Copy (Paste-Ready)

- **App name** *(14 / 30 chars)*:
  `Pocket Gull AI`

- **Short description** *(76 / 80 chars)*:
  `Local-first clinical care strategy, FHIR R4 workspace & AI reference co-pilot`

- **Full description**:
```text
Pocket Gull AI is a local-first clinical care strategy, documentation, and FHIR R4 interoperability workspace built by PocketGull LLC for licensed clinicians, healthcare educators, and researchers.

KEY CAPABILITIES
• Local-First Privacy Architecture: Clinical notes, care plans, and active session state remain encrypted on your device using Web Crypto AES-GCM—never persisted to external databases.
• FHIR R4 Interoperability: Inspect and export de-identified HL7 FHIR R4 bundles and structured clinical summaries.
• Evidence-Grounded Reference: Organize symptoms, biomarkers, and peer-reviewed references with transparent citations and Popperian falsifiability checks.
• Granular Consent-as-Code: Toggle individual data scopes on or off in real time, plus 1-click CSPRNG cryptographic state purge whenever you finish a session.
• Hardened Security Posture: End-to-end TLS 1.3, Mozilla HTTP Observatory Grade A+ headers, and Zero-Data-Retention (ZDR) AI transit hygiene.

IMPORTANT CLINICAL DISCLAIMER
Pocket Gull AI is a Non-Device Clinical Decision Support (CDS) and educational reference platform intended for licensed healthcare professionals and researchers under FDA 21 CFR §520(o). It is NOT an FDA-cleared diagnostic medical device and does not diagnose, treat, cure, or prevent any disease. All AI-assisted summaries must be independently reviewed and verified by a licensed medical professional before any clinical action.

Built in Portland, Oregon by PocketGull LLC.
Website: https://pocketgull.com
Privacy Policy: https://pocketgull.app/privacy-policy.html
Support / DPO: dpo@pocketgull.app
```

---

## 3. Store Graphics Included in This Folder

| Asset | File | Exact Spec |
| :--- | :--- | :--- |
| **App Icon** | `app-icon-512x512.png` | `512 × 512` PNG (32-bit) |
| **Feature Graphic** | `feature-graphic-1024x500.png` | `1024 × 500` PNG (PocketGull v4.0 Slab/UI/Mono typography) |
| **Phone Screenshot 1** | `phone-01-clinical-cockpit-1080x1920.png` | `1080 × 1920` PNG (9:16 — Clinician Suite Gateway) |
| **Phone Screenshot 2** | `phone-02-care-workspace-1080x1920.png` | `1080 × 1920` PNG (9:16 — In-App Data Privacy & AI Disclosure) |
| **Phone Screenshot 3** | `phone-04-triage-roster-1080x1920.png` | `1080 × 1920` PNG (9:16 — Live Clinical Triage & Command Roster) |
| **Phone Screenshot 4** | `phone-03-privacy-policy-1080x1920.png` | `1080 × 1920` PNG (9:16 — HIPAA Safe Harbor Privacy Policy) |

---

## 4. Play Console App Content & Policy Declarations

Use these exact, policy-aligned entries (100% consistent with `https://pocketgull.app/privacy-policy.html`):

1. **Privacy policy URL**:
   `https://pocketgull.app/privacy-policy.html`
   *(Static HTML HTTP 200 OK — verified crawler-readable without JavaScript.)*
2. **App access**:
   Select **All or some functionality is restricted** (or **All functionality is available without special access**) and provide a clear reviewer note: *"Tap `TRIAGED SITUATION (ALL 19 PATIENTS)` on the entry screen to enter the live clinical cockpit immediately with synthetic demo patients—no external credentials or biometric passkey required."*
3. **Ads**:
   **No, my app does not contain ads.**
4. **Target audience & content**:
   **18 and over** (clinicians, adult learners, and researchers; do *not* select under-13 children as a primary target audience so Families Policy does not block clinical CDS tools).
5. **Health apps declaration**:
   - Select **Healthcare services and management** and/or **Clinical decision support** (matching non-device CDS reference scope; do **not** claim medical device clearance or automated diagnosis).
   - Reference `https://pocketgull.app/privacy-policy.html` for HIPAA Safe Harbor §164.514 & FDA 21 CFR §520(o) disclosures.
6. **Data safety** *(aligned with Section 2 & Section 6–8 of `privacy-policy.html`)*:
   - **Collects or shares user data?** → **Yes** *(for optional Google Sign-In name/email, optional ephemeral Google Health API biometrics in RAM, and 90-day SHA-256 anonymized server audit logs; clinical records stay encrypted locally on device).*
   - **Encrypted in transit?** → **Yes** (TLS 1.3 + HSTS preload).
   - **Users can request data deletion?** → **Yes** (in-app 1-Click CSPRNG State Purge + DPO deletion email `dpo@pocketgull.app`; account deletion link: `https://pocketgull.app/privacy-policy.html#rights`).
   - **Data sold or shared for advertising?** → **No**.
   - **Data processed ephemerally?** → **Yes** (for AI prompts under Zero-Data-Retention and in-RAM biometric streams).
7. **AI-Generated Content Policy**:
   Confirm that Pocket Gull includes clear AI disclosure, human-clinician verification notice, and user controls to report/flag inaccurate outputs.
8. **Store Categorization**:
   - **App category**: **Medical**
   - **Developer website**: `https://pocketgull.com`
   - **Contact email**: `dpo@pocketgull.app`
