# Earthlight Radio for Mac

Two small apps that open the stations at earthlightradio.com:

- **Earthlight.saver**: a screen saver. Options: station, change station every 10/30/60 minutes, music on or off (off by default). Loads the station with `?stream&lite`, and stops the page when the screen saver ends (macOS 14+ keeps the screen saver process running otherwise).
- **Earthlight Radio.app**: a menu bar app (no Dock icon). Pick a station to play it in a 16:9 window; close or hide the window and the sound keeps going; float above other windows; full screen; Stop.

The station list comes from `engine/stations.js` at build time (`tools/stations-json.js`), so a new station shows up in the next build.

## Build

On a Mac with the Xcode command line tools and Node:

```
native/mac/build.sh
```

Output: `native/mac/build/Earthlight-Screensaver.zip` and `Earthlight-MenuBar.zip`, universal (Apple silicon + Intel), macOS 11+.

GitHub Actions (`.github/workflows/mac-apps.yml`) builds them on every pull request that touches these files, and on `main` publishes them to the `mac-apps` release that `/apps/` links to.

## Signing

The builds are ad-hoc signed, so macOS asks people to confirm the first launch (System Settings, Privacy & Security, Open Anyway). With an Apple Developer account ($99/year), set `SIGN_ID` to the Developer ID certificate and notarize with `xcrun notarytool` so the warning goes away. The account and certificate belong to Peter; never commit them.
