# secfactor for Android

Native Kotlin & Jetpack Compose port of the **secfactor** 2FA authenticator and password vault, wired to the same Firebase project and named Firestore database as the web app.

## Features

- **2FA Authenticator**: RFC 6238 TOTP (`SHA-1`, `SHA-256`, `SHA-512`; 6/8 digits; 30s/60s cycles), live countdown rings, tap-to-copy, pin, search/category filters, and inline two-step deletes.
- **Password Vault**: Create/edit/search/pin entries with a length-configurable generator, strength bar, reveal toggles, and quick copy.
- **Camera QR Scanner & Full-Screen Viewer**: CameraX + ML Kit `otpauth://` barcode scanner plus ZXing QR export with a full-screen dialog and explicit **Close** button.
- **Inline Account Center**: 4-tab bottom navigation (`2FA`, `Passwords`, `Add`, `Account`) with Sign-in details, Vault tools, Secondary password (PBKDF2-SHA256, 120k), Secondary 2FA (30s 6-digit TOTP), **Auto-lock on inactivity** (`30s`–`2h` stepped slider), device-bound session management, and permanent account deletion.
- **Web-Compatible Backups**: Export and import **AES-256-GCM + PBKDF2-SHA256 (150k)** encrypted or plain JSON backups compatible with the web app.

## Fixing Google & GitHub Sign-In (Required Once)

Both Google Sign-In and GitHub Sign-In on Android require your **APK's signing fingerprint (SHA-1 / SHA-256)** and **`google-services.json`** to be configured in Firebase project `gen-lang-client-0654627592`.

1. **Keep a permanent signing key in GitHub Actions** *(important: otherwise GitHub generates a new random debug SHA-1 on every build!)*
   Generate a keystore once on your computer:
   ```bash
   keytool -genkeypair -v -keystore secfactor.jks -alias secfactor \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
   Base64-encode it (`base64 -w0 secfactor.jks` on Linux/macOS, or `[Convert]::ToBase64String([IO.File]::ReadAllBytes("secfactor.jks"))` in PowerShell) and add these **GitHub Repository Secrets** (*Settings → Secrets and variables → Actions*):
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`secfactor`)
   - `ANDROID_KEY_PASSWORD`
2. **Register the Android app in Firebase Console**:
   - Open [Firebase Console](https://console.firebase.google.com/) → project `gen-lang-client-0654627592` → **Project Settings → Your apps → Add app → Android**.
   - Package name: `com.secfactor.app`
   - Paste the **SHA-1** and **SHA-256** printed in your GitHub Actions run **Summary** (or inside the app's sign-in error banner).
3. **Add `google-services.json`**:
   - Download `google-services.json` from Firebase Console after adding the SHA-1/SHA-256.
   - Either commit it at `android/app/google-services.json` OR paste its full JSON into a GitHub Actions secret named `GOOGLE_SERVICES_JSON`.
4. **Verify Auth providers in Firebase Console**:
   - Under **Authentication → Sign-in method**, confirm **Google** and **GitHub** are enabled.
   - For GitHub, ensure your GitHub OAuth app's **Authorization callback URL** is `https://gen-lang-client-0654627592.firebaseapp.com/__/auth/handler`.
5. **Re-run the `Build Android APK` workflow** and install the newly downloaded APK.

> The named Firestore database ID (`ai-studio-secfactor-799dfd09-a2f8-4913-ae84-dee218d868c8`) and fallback config are already included in `app/src/main/res/values/firebase_applet_config.xml`.

## Building the APK

This repository includes a GitHub Actions workflow because the web sandbox does not have Java, Gradle, or the Android SDK installed.

### Option A: GitHub Actions (No local Android Studio required)
1. Push your changes to GitHub on the `main` branch (or trigger **Build Android APK** manually from the **Actions** tab).
2. Download the **`secfactor-debug-apk`** artifact containing `secfactor-debug.apk`.

### Option B: Local Android Studio / Gradle
1. Open the `/android` folder in **Android Studio** (JDK 17, Android SDK 35).
2. Let Gradle sync, then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**, or run:
   ```bash
   gradle :app:assembleDebug
   ```
   The compiled APK will be generated at:
   `android/app/build/outputs/apk/debug/app-debug.apk`
