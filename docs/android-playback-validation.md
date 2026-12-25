# Aurelia Android playback validation

## Lifecycle

- Continue playback after dismissing the activity from recents.
- Native audio-focus handling owns interruption behaviour.
- Remote commands use the shared playback coordinator.
- Background analytics use native playback progress events.
- Qualified plays persist immediately.
- Ordinary listening duration is checkpointed after ten seconds.
- Failed analytics writes retain dirty state and retry.
- No permanent analytics polling interval runs while idle.

## Physical device release checklist

- [ ] Play music with the screen locked for 30 minutes.
- [ ] Dismiss the activity while music is playing.
- [ ] Reopen and verify active track and position.
- [ ] Verify notification play and pause.
- [ ] Verify notification previous and next.
- [ ] Verify notification seek.
- [ ] Verify Bluetooth headset media controls.
- [ ] Disconnect wired or Bluetooth headphones.
- [ ] Receive and end a phone call.
- [ ] Test transient audio focus loss from another app.
- [ ] Test permanent audio focus loss.
- [ ] Verify playback speed and equalizer after interruption.
- [ ] Verify background listening duration.
- [ ] Verify qualified plays are not duplicated.
- [ ] Verify analytics survive a normal process restart.
- [ ] Verify behaviour under battery saver.
- [ ] Verify behaviour with OEM background restrictions.
- [ ] Confirm no continuous analytics polling while paused.
- [ ] Confirm Android 13+ notification behaviour.
- [ ] Confirm Android 14+ media playback service behaviour.

Force-stop is not equivalent to dismissing an activity.
Android may terminate playback after force-stop or process death.
Automatic playback resurrection is not guaranteed.

Device validation is required before release.
