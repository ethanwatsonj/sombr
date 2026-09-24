#!/bin/bash
# Make macOS menu bar show Sombr in electron-vite / npm run dev
# by updating the local Electron.app bundle name (dev-only).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$ROOT/node_modules/electron/dist/Electron.app/Contents/Info.plist"
if [[ ! -f "$PLIST" ]]; then
  exit 0
fi
if command -v /usr/libexec/PlistBuddy >/dev/null 2>&1; then
  /usr/libexec/PlistBuddy -c 'Set :CFBundleName Sombr' "$PLIST" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c 'Add :CFBundleName string Sombr' "$PLIST"
  /usr/libexec/PlistBuddy -c 'Set :CFBundleDisplayName Sombr' "$PLIST" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c 'Add :CFBundleDisplayName string Sombr' "$PLIST"
fi
