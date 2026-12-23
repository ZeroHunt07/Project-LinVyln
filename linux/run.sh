#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$APP_DIR"

if [ ! -f widget.html ]; then
  echo "Error: widget.html is missing in $APP_DIR. Re-download all Linux files from SpinPix."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installing Electron for SpinPix Linux widget..."
  npm install
fi

if ! command -v playerctl >/dev/null 2>&1; then
  echo "Tip: Install 'playerctl' so SpinPix syncs live with your Spotify desktop app:"
  echo "  Ubuntu/Debian: sudo apt install playerctl"
  echo "  Arch:          sudo pacman -S playerctl"
  echo "  Fedora:        sudo dnf install playerctl"
fi

# Use X11/XWayland by default because Linux Wayland compositors block window
# dragging & corner snapping via setPosition(). Set SPINPIX_WAYLAND=1 to opt in.
if [ "${SPINPIX_WAYLAND:-0}" = "1" ]; then
  EXTRA_FLAGS=(--ozone-platform-hint=auto)
else
  EXTRA_FLAGS=(--ozone-platform=x11)
fi

SANDBOX_BIN="$APP_DIR/node_modules/electron/dist/chrome-sandbox"
if [ "${SPINPIX_NO_SANDBOX:-0}" = "1" ]; then
  EXTRA_FLAGS+=(--no-sandbox)
elif [ -f "$SANDBOX_BIN" ]; then
  OWNER="$(stat -c '%u' "$SANDBOX_BIN" 2>/dev/null || echo '')"
  PERMS="$(stat -c '%a' "$SANDBOX_BIN" 2>/dev/null || echo '')"
  if [ "$OWNER" != "0" ] || [ "$PERMS" != "4755" ]; then
    echo "Notice: chrome-sandbox is not root:4755; falling back to --no-sandbox."
    EXTRA_FLAGS+=(--no-sandbox)
  fi
fi

exec npx electron "${EXTRA_FLAGS[@]}" .
