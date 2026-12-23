#!/usr/bin/env bash
set -euo pipefail

# Watches Linux MPRIS (playerctl) for Spotify opened in Chrome/Chromium/Brave
# (or Spotify desktop) and automatically launches SpinPix once.
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="${XDG_RUNTIME_DIR:-/tmp}/spinpix-widget.pid"

is_spinpix_running() {
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || echo '')"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    rm -f "$PID_FILE"
  fi
  pgrep -f "electron.*$APP_DIR" >/dev/null 2>&1
}

is_spotify_in_chrome_or_desktop() {
  command -v playerctl >/dev/null 2>&1 || return 1
  local players
  players="$(playerctl -l 2>/dev/null || true)"
  [ -n "$players" ] || return 1

  while IFS= read -r player; do
    [ -n "$player" ] || continue
    case "$player" in
      *spotify*|*Spotify*)
        return 0
        ;;
      *chrom*|*Chrom*|*brave*|*Brave*)
        local url title
        url="$(playerctl -p "$player" metadata xesam:url 2>/dev/null || true)"
        title="$(playerctl -p "$player" metadata xesam:title 2>/dev/null || true)"
        if [[ "$url" == *"open.spotify.com"* ]] || [[ "$title" == *"Spotify"* ]]; then
          return 0
        fi
        ;;
    esac
  done <<< "$players"
  return 1
}

echo "[SpinPix Watcher] Watching for Spotify in Chrome..."
WAS_ACTIVE=0
while true; do
  if is_spotify_in_chrome_or_desktop; then
    if [ "$WAS_ACTIVE" = "0" ] && ! is_spinpix_running; then
      echo "[SpinPix Watcher] Spotify detected — launching SpinPix!"
      "$APP_DIR/run.sh" >/dev/null 2>&1 &
      echo $! > "$PID_FILE"
    fi
    WAS_ACTIVE=1
  else
    WAS_ACTIVE=0
  fi
  sleep 2
done
