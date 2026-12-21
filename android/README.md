# secfactor for Android

Native Kotlin & Jetpack Compose port of the **secfactor** 2FA authenticator and password vault, wired to the same Firebase project and named Firestore database as the web app.

## Features

- **2FA Authenticator**: RFC 6238 TOTP (`SHA-1`, `SHA-256`, `SHA-512`; 6/8 digits; 30s/60s cycles), live countdown rings, tap-to-copy, pin, search/category filters, and inline two-step deletes.
- **Password Vault**: Create/edit/search/pin entries with a length-configurable generator, strength bar, reveal toggles, and quick copy.
- **Camera QR Scanner & Full-Screen Viewer**: CameraX + ML Kit `otpauth://` barcode scanner plus ZXing QR export with a full-screen dialog and explicit **Close** button.
- **Inline Account Center**: 4-tab bottom navigation (`2FA`, `Passwords`, `Add`, `Account`) with Sign-in details, Vault tools, Secondary password (PBKDF2-SHA256, 120k), Secondary 2FA (30s 6-digit TOTP), **Auto-lock on inactivity** (`30s`–`2h` stepped slider), device-bound session management, and permanent account deletion.
- **Web-Compatible Backups**: Export and import **AES-256-GCM + PBKDF2-SHA256 (150k)** encrypted or plain JSON backups compatible with the web app.

## Firebase Setup (Required for Google Sign-In)

1. Open the [Firebase Console](https://console.firebase.google.com/) for project `gen-lang-client-0654627592`.
2. Add an **Android app** with package name `com.secfactor.app`.
3. Register your **SHA-1** and **SHA-256** signing fingerprints (for debug builds, run `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`).
4. Download `google-services.json` and place it at `android/app/google-services.json`. The Gradle build automatically applies the `com.google.gms.google-services` plugin once the file is present.
5. Make sure **Google** and **GitHub** sign-in providers are enabled in Firebase Authentication. For GitHub OAuth on Android, add the Firebase callback URL in your GitHub OAuth app.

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
