# Aurelia Android release

## Version

- Application ID: com.kat.music.rn
- Version name: 15.8.0
- Version code: 37
- APK: Aurelia-15.8.0.apk
- Default ABI: arm64-v8a
- Hermes: enabled
- React Native new architecture: disabled

Application identity remains unchanged.

## Production signing

Release signing requires these process environment variables:

- AURELIA_STORE_FILE
- AURELIA_STORE_PASSWORD
- AURELIA_KEY_ALIAS
- AURELIA_KEY_PASSWORD

The default production keystore location is:

    %USERPROFILE%\.aurelia-signing\aurelia-release.p12

Never commit the keystore or its passwords.

Keep an encrypted backup of the signing key.
Losing the signing key can prevent future APK updates.

An APK signed with a new certificate cannot replace an
installation signed with a different certificate.

Debug builds use Android's default debug signing configuration.

## Release configuration verification

From the android directory:

    .\gradlew.bat :app:verifyAureliaReleaseSigning :app:validateSigningRelease --console=plain

## Release build

    .\gradlew.bat :app:assembleRelease --console=plain

Output:

    android/app/build/outputs/apk/release/Aurelia-15.8.0.apk

## Optional R8 optimization

    .\gradlew.bat :app:assembleRelease -PaureliaMinify=true --console=plain

R8 and resource shrinking are opt-in until the optimized
APK has passed physical-device regression testing.

The default release build prioritizes compatibility.

## Release verification

- Verify APK signature using Android SDK apksigner.
- Verify package identity and version.
- Verify installation and upgrade compatibility.
- Verify playback and background controls.
- Verify library scanning and imported audio.
- Verify equalizer and visualizer.
- Verify playlists, lyrics and listening history.
- Verify accessibility and custom themes.
- Retain mapping.txt when R8 is enabled.
