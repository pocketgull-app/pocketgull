# PocketGull Android Trusted Web Activity (TWA)

Clean-room Android Trusted Web Activity wrapper for **`https://pocketgull.app`** (`PocketGull LLC`).

- **Application ID**: `app.pocketgull.twa`
- **Digital Asset Links**: Served from [`public/.well-known/assetlinks.json`](../../public/.well-known/assetlinks.json) (`Content-Type: application/json`, `Cross-Origin-Resource-Policy: cross-origin`, zero redirects).
- **Security Posture**: `android:allowBackup="false"`, HTTPS-only `network_security_config`, R8 minification & resource shrinking enabled, zero hardcoded signing secrets in git.

## Building a Signed Release APK / AAB

Set the signing environment variables from your sovereign out-of-repo keystore backup (`C:\Users\philg\Pocketgull\_sovereign-backups\android-keystores\`), then run Gradle with JDK 17+:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio1\jbr"
.\gradlew.bat assembleRelease bundleRelease
```

## Google Play App Signing Note

When publishing the `.aab` to Google Play with Play App Signing enabled, copy the **App signing key certificate SHA-256** from Play Console (*Setup → App signing*) and add it as a second entry in `public/.well-known/assetlinks.json` alongside the local signing fingerprint so Chrome hides the address bar for Play Store installs.
