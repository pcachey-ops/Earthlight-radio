#!/bin/bash
# Builds the Earthlight Radio Mac apps on macOS with the Xcode command line tools (no Xcode project, no paid account).
#   native/mac/build.sh            -> native/mac/build/Earthlight-Screensaver.zip and Earthlight-MenuBar.zip
# Both are universal (Apple silicon + Intel), need macOS 11+, and are ad-hoc signed (not notarized).
# Set SIGN_ID="Developer ID Application: ..." to sign with a real certificate once there is an Apple Developer account.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$HERE/build"; rm -rf "$OUT"; mkdir -p "$OUT/tmp"
VERSION="${VERSION:-1.0.$(date -u +%Y%m%d)}"
MIN=11.0
SIGN_ID="${SIGN_ID:--}"
SDK="$(xcrun --sdk macosx --show-sdk-path)"

node "$HERE/tools/stations-json.js" "$ROOT" > "$OUT/tmp/stations.json"

# app icon from the site's 512 px icon
ICONSET="$OUT/tmp/Earthlight.iconset"; mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$ROOT/icons/icon-512.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  d=$((s*2)); [ $d -le 512 ] && sips -z $d $d "$ROOT/icons/icon-512.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
cp "$ROOT/icons/icon-512.png" "$ICONSET/icon_256x256@2x.png"
cp "$ROOT/icons/icon-512.png" "$ICONSET/icon_512x512.png"
iconutil -c icns "$ICONSET" -o "$OUT/tmp/Earthlight.icns"

# compile one module for both architectures and lipo them together
#   $1 output binary, $2 kind (bundle|exe), $3 module name, rest: sources
compile() {
  local out="$1" kind="$2" mod="$3"; shift 3
  local parts=()
  for arch in arm64 x86_64; do
    local o="$OUT/tmp/$mod-$arch"
    if [ "$kind" = bundle ]; then
      swiftc -O -sdk "$SDK" -target "$arch-apple-macos$MIN" -module-name "$mod" -parse-as-library \
        -emit-executable -Xlinker -bundle -o "$o" "$@" \
        -framework ScreenSaver -framework WebKit -framework AppKit
    else
      swiftc -O -sdk "$SDK" -target "$arch-apple-macos$MIN" -module-name "$mod" \
        -o "$o" "$@" -framework WebKit -framework AppKit
    fi
    parts+=("$o")
  done
  lipo -create "${parts[@]}" -output "$out"
  file "$out"
}

plist() { # $1 path, then key=value pairs (string values; "true"/"false" become booleans)
  local p="$1"; shift
  { echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo '<plist version="1.0"><dict>'
    for kv in "$@"; do k="${kv%%=*}"; v="${kv#*=}"
      echo "  <key>$k</key>"
      case "$v" in true|false) echo "  <$v/>";; *) echo "  <string>$v</string>";; esac
    done
    echo '</dict></plist>'; } > "$p"
}

# ---- screen saver: Earthlight.saver ----
SAVER="$OUT/Earthlight.saver"
mkdir -p "$SAVER/Contents/MacOS" "$SAVER/Contents/Resources"
compile "$SAVER/Contents/MacOS/Earthlight" bundle EarthlightSaver "$HERE/Shared/Stations.swift" "$HERE/Screensaver/EarthlightSaver.swift"
plist "$SAVER/Contents/Info.plist" \
  CFBundleIdentifier=com.earthlightradio.screensaver CFBundleName=Earthlight CFBundleDisplayName="Earthlight Radio" \
  CFBundleExecutable=Earthlight CFBundlePackageType=BNDL CFBundleShortVersionString="$VERSION" CFBundleVersion="$VERSION" \
  CFBundleInfoDictionaryVersion=6.0 NSPrincipalClass=EarthlightSaverView LSMinimumSystemVersion=$MIN \
  NSHumanReadableCopyright="© 2026 Earthlight Radio"
cp "$OUT/tmp/stations.json" "$SAVER/Contents/Resources/"
sips -z 58 90 "$ROOT/og/iss.jpg" -s format png --out "$SAVER/Contents/Resources/thumbnail.png" >/dev/null
sips -z 116 180 "$ROOT/og/iss.jpg" -s format png --out "$SAVER/Contents/Resources/thumbnail@2x.png" >/dev/null
codesign --force --sign "$SIGN_ID" --timestamp=none "$SAVER"

# ---- menu bar app: Earthlight Radio.app ----
APP="$OUT/Earthlight Radio.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
compile "$APP/Contents/MacOS/Earthlight Radio" exe EarthlightMenuBar "$HERE/Shared/Stations.swift" "$HERE/MenuBar/main.swift"
plist "$APP/Contents/Info.plist" \
  CFBundleIdentifier=com.earthlightradio.menubar CFBundleName="Earthlight Radio" CFBundleDisplayName="Earthlight Radio" \
  CFBundleExecutable="Earthlight Radio" CFBundlePackageType=APPL CFBundleShortVersionString="$VERSION" CFBundleVersion="$VERSION" \
  CFBundleInfoDictionaryVersion=6.0 CFBundleIconFile=Earthlight LSMinimumSystemVersion=$MIN LSUIElement=true \
  NSHighResolutionCapable=true LSApplicationCategoryType=public.app-category.entertainment \
  NSHumanReadableCopyright="© 2026 Earthlight Radio"
cp "$OUT/tmp/stations.json" "$OUT/tmp/Earthlight.icns" "$APP/Contents/Resources/"
cp "$OUT/tmp/Earthlight.icns" "$SAVER/Contents/Resources/"
codesign --force --sign "$SIGN_ID" --timestamp=none "$SAVER"
codesign --force --sign "$SIGN_ID" --timestamp=none "$APP"

codesign --verify --verbose "$SAVER" "$APP"
plutil -lint "$SAVER/Contents/Info.plist" "$APP/Contents/Info.plist"

cd "$OUT"
ditto -c -k --keepParent "Earthlight.saver" Earthlight-Screensaver.zip
ditto -c -k --keepParent "Earthlight Radio.app" Earthlight-MenuBar.zip
rm -rf tmp
ls -la "$OUT"
