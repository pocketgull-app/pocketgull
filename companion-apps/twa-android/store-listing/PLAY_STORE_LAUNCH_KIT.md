# PocketGull — Google Play & Samsung Galaxy Store Launch Pack

Everything you need to paste directly into **Google Play Console** (`PocketGull LLC` · Account ID `7780324200775464728`) and **Samsung Galaxy Store** for launch.

---

## 1. Release Binaries & Signing Fingerprints

| Artifact | Location (Outside Git) | Use |
| :--- | :--- | :--- |
| **Android App Bundle (`.aab`)** | `C:\Users\philg\Pocketgull\_sovereign-backups\android-builds\PocketGull-TWA-v1.42.2-release.aab` | Google Play Console (*Internal testing* → *Production*) |
| **Signed Release APK (`.apk`)** | `C:\Users\philg\Pocketgull\_sovereign-backups\android-builds\PocketGull-TWA-v1.42.2-release.apk` | Samsung Galaxy Store & direct sideload |
| **Package ID** | `app.pocketgull.twa` | `versionCode 3` (`1.42.2`), `targetSdk 36`, `minSdk 26`, R8 minified |
| **Local Upload / Direct-APK SHA-256** | `B2:E3:3F:C1:DE:34:BE:34:B1:FE:DE:75:4F:F8:37:37:41:E9:04:CB:DC:92:9C:DD:B3:B6:9B:2E:2C:E6:C3:03` | Verified in `public/.well-known/assetlinks.json` |
| **Play App Signing SHA-256 (Quantum-Ready Classical)** | `90:04:6D:3E:53:25:F1:28:B7:36:FD:CA:59:B7:D8:2F:CA:6A:BE:8F:AD:96:B2:67:19:CE:92:59:CB:44:27:8D` | Verified in `public/.well-known/assetlinks.json` |
| **Play App Signing SHA-256 (Post-Quantum)** | `DD:B4:84:B1:AE:74:9B:2A:AD:C6:B1:86:48:0F:FA:D0:9D:7A:5F:32:88:22:6F:AF:72:85:62:9B:72:97:CB:A1` | Verified in `public/.well-known/assetlinks.json` |
| **Play App Signing SHA-256 (Initial Play Key)** | `D0:83:95:C7:76:C0:01:C1:A6:B9:18:90:B5:F8:B4:AE:89:33:9C:90:95:E7:77:44:F4:5E:8D:E5:94:21:35:F4` | Verified in `public/.well-known/assetlinks.json` |

---

## 2. Main Store Listing Copy (Paste-Ready)

- **App name** *(10 / 30 chars)*:
  `PocketGull`

- **Short description** *(72 / 80 chars)*:
  `On-device clinical care strategy, FHIR R4 workspace & reference co-pilot`

- **Full description**:
```text
PocketGull is a local-first clinical care strategy, documentation, and FHIR R4 interoperability workspace built by PocketGull LLC for licensed clinicians, healthcare educators, and researchers.

KEY CAPABILITIES
• Local-First Privacy Architecture: Clinical notes, care plans, and active session state remain encrypted on your device using Web Crypto AES-GCM—never persisted to external databases.
• FHIR R4 Interoperability: Inspect and export de-identified HL7 FHIR R4 bundles and structured clinical summaries.
• Evidence-Grounded Reference: Organize symptoms, biomarkers, and peer-reviewed references with transparent citations and falsifiability checks.
• Granular Consent-as-Code: Toggle individual data scopes on or off in real time, plus 1-click CSPRNG cryptographic state purge whenever you finish a session.
• Hardened Security Posture: End-to-end TLS 1.3, Mozilla HTTP Observatory Grade A+ headers, and Zero-Data-Retention (ZDR) transit hygiene.

IMPORTANT CLINICAL DISCLAIMER
PocketGull is a Non-Device Clinical Decision Support (CDS) and educational reference platform intended for licensed healthcare professionals and researchers under FDA 21 CFR §520(o). It is NOT an FDA-cleared diagnostic medical device and does not diagnose, treat, cure, or prevent any disease. All decision-support summaries must be independently reviewed and verified by a licensed medical professional before any clinical action.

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
| **Phone Screenshot 1** | `phone-01-clinician-gateway-1080x1920.png` | `1080 × 1920` PNG (9:16 — Clinician Suite Gateway) |
| **Phone Screenshot 2** | `phone-02-patient-workspace-1080x1920.png` | `1080 × 1920` PNG (9:16 — 3D Anatomy & Patient Chart Workspace) |
| **Phone Screenshot 3** | `phone-03-clinical-strategy-1080x1920.png` | `1080 × 1920` PNG (9:16 — Longitudinal Vitals & WHO SDG 3.4 Telemetry) |
| **Phone Screenshot 4** | `phone-04-case-brief-1080x1920.png` | `1080 × 1920` PNG (9:16 — Cardiometabolic Case Brief & FHIR R4 Bundle) |
| **Tablet Screenshot 1 (7" & 10")** | `tablet-01-clinical-workspace-1920x1080.png` | `1920 × 1080` PNG (16:9 — Split-Pane 3D Anatomy & Clinical Lenses) |
| **Tablet Screenshot 2 (7" & 10")** | `tablet-02-care-strategy-1920x1080.png` | `1920 × 1080` PNG (16:9 — Vitals, Biomarkers & SOAP Care Strategy) |

---

## 4. Play Console App Content & Policy Declarations (11 / 12 Already Saved)

1. **Privacy policy URL**: `https://pocketgull.app/privacy-policy.html` *(live static HTML HTTP 200)*
2. **App access**: `Clinician Demo Mode` — scroll below the Gesture Pad on the gateway screen and tap `Demo Mode` to open the synthetic patient workspace (Charles Darwin) with no credentials required
3. **Ads**: None · **Target audience**: `18 and over` · **Category**: `Medical`
4. **Health apps**: `Clinical decision support` + `Healthcare services and management`
5. **Trader status**: `PocketGull LLC` (`Trader`)
6. **Data safety**: Encrypted in transit, OAuth sign-in, ephemeral health info, deletion URL `https://pocketgull.app/privacy-policy.html#rights`
