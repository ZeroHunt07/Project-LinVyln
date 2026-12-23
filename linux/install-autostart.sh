#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
chmod +x "$APP_DIR/run.sh" "$APP_DIR/spinpix-watcher.sh"

AUTOSTART_DIR="$HOME/.config/autostart"
mkdir -p "$AUTOSTART_DIR"

cat > "$AUTOSTART_DIR/spinpix-watcher.desktop" <<EOF
[Desktop Entry]
Name=SpinPix Spotify Watcher
Comment=Auto-starts SpinPix when Spotify opens in Chrome
Exec=$APP_DIR/spinpix-watcher.sh
Terminal=false
Type=Application
X-GNOME-Autostart-enabled=true
NoDisplay=true
EOF

# Start the watcher immediately for this session too
nohup "$APP_DIR/spinpix-watcher.sh" >/dev/null 2>&1 &

echo "Installed SpinPix auto-start watcher!"
echo "SpinPix will now launch automatically whenever you open Spotify in Chrome."
echo "To disable later: rm ~/.config/autostart/spinpix-watcher.desktop"
