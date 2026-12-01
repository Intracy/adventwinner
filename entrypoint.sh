#!/bin/sh
set -e
mkdir -p /data/browser-profil
rm -f /tmp/.X99-lock

Xvfb :99 -screen 0 "$SCREEN" -nolisten tcp &
sleep 1
fluxbox >/dev/null 2>&1 &

VNC_ARGS="-display :99 -forever -shared -rfbport 5900 -quiet"
if [ -n "$VNC_PASSWORD" ]; then
  x11vnc -storepasswd "$VNC_PASSWORD" /tmp/vncpass >/dev/null
  VNC_ARGS="$VNC_ARGS -rfbauth /tmp/vncpass"
else
  VNC_ARGS="$VNC_ARGS -nopw"
fi
x11vnc $VNC_ARGS &
websockify --web /usr/share/novnc 6080 localhost:5900 >/dev/null 2>&1 &

exec node /app/src/server.js
