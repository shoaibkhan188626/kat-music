# Aurelia 15.8.0 - Release acceptance

## Build gates

- [ ] Targeted Jest regression suite passes.
- [ ] JavaScript production bundle completes.
- [ ] Android release Kotlin and Java compilation completes.
- [ ] Duplicate class validation passes.
- [ ] Release APK assembly completes.
- [ ] APK signature verifies.
- [ ] Application ID is com.kat.music.rn.
- [ ] Version name is 15.8.0.
- [ ] Version code is 37.
- [ ] APK supports arm64-v8a.
- [ ] Signing certificate matches the intended installation.

## Critical device gates

- [ ] Fresh installation and first launch.
- [ ] Existing installation upgrade, where signatures match.
- [ ] Permission denial and permission recovery.
- [ ] MediaStore library scan.
- [ ] SAF import and imported metadata extraction.
- [ ] Local playback with network disabled.
- [ ] Play, pause, seek, previous and next.
- [ ] Queue editing, shuffle and repeat.
- [ ] Resume after activity dismissal.
- [ ] Lock-screen and notification controls.
- [ ] Bluetooth and wired headset controls.
- [ ] Audio focus interruption and recovery.
- [ ] Equalizer presets and custom profile.
- [ ] Audio-session changes and visualizer.
- [ ] Lyrics import, editing and synchronization.
- [ ] Playlist creation, editing and M3U exchange.
- [ ] Listening analytics and background persistence.
- [ ] Light mode, dark mode and custom accent.
- [ ] TalkBack and reduced-motion preferences.
- [ ] Restart without unexpected data loss.
- [ ] At least 30 minutes of continuous background playback.

## Release policy

Do not treat successful unit tests as proof of Android runtime correctness.

The default release uses production signing with R8 disabled.
R8 remains optional until separately validated.

Do not uninstall an existing installation automatically.
Signing mismatches require a deliberate migration decision.

A failed critical device gate blocks release acceptance.

## Known validation limits

- Separate JavaScript runtime coordination requires device verification.
- OEM background restrictions vary.
- Force-stop recovery is not guaranteed.
- Native audio effects depend on device support.
- Accessibility coverage is not certification.
- Performance improvements have not been benchmarked.
