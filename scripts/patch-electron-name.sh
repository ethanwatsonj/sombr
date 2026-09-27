#!/bin/bash
# Make macOS menu bar / dock show Sombr in electron-vite / npm run dev
# by updating the local Electron.app bundle name + icon (dev-only).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/node_modules/electron/dist/Electron.app"
PLIST="$APP/Contents/Info.plist"
ICON_SRC="$ROOT/resources/icon.icns"
ICON_DST="$APP/Contents/Resources/electron.icns"

if [[ ! -f "$PLIST" ]]; then
  exit 0
fi

if command -v /usr/libexec/PlistBuddy >/dev/null 2>&1; then
  /usr/libexec/PlistBuddy -c 'Set :CFBundleName Sombr' "$PLIST" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c 'Add :CFBundleName string Sombr' "$PLIST"
  /usr/libexec/PlistBuddy -c 'Set :CFBundleDisplayName Sombr' "$PLIST" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c 'Add :CFBundleDisplayName string Sombr' "$PLIST"
fi

if [[ -f "$ICON_SRC" && -d "$(dirname "$ICON_DST")" ]]; then
  cp "$ICON_SRC" "$ICON_DST"
fi
