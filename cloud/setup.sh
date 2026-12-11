#!/usr/bin/env bash
# Earthlight Radio cloud box: one-time setup on a fresh Ubuntu 24.04 server.
# Run as root:   bash setup.sh
# Installs Google Chrome, Xvfb, PulseAudio and ffmpeg, makes an "earthlight"
# user, installs the station service, and closes every port except SSH.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root (sudo bash setup.sh)"; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

echo "== packages"
apt-get update -q
apt-get install -y -q xvfb x11-utils pulseaudio pulseaudio-utils ffmpeg \
  fonts-noto-core fonts-noto-color-emoji fonts-dejavu-core curl ca-certificates ufw htop

echo "== Google Chrome (has the H.264 codec the NASA footage needs; Ubuntu's Chromium is a snap and doesn't run well as a service)"
if ! command -v google-chrome >/dev/null; then
  curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y -q /tmp/chrome.deb && rm -f /tmp/chrome.deb
fi
google-chrome --version

echo "== user and folders"
id earthlight >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/earthlight --shell /usr/sbin/nologin earthlight
install -d -o earthlight -g earthlight -m 755 /var/lib/earthlight
install -d -o root -g root -m 700 /etc/earthlight
install -d -m 755 /opt/earthlight
install -m 755 "$HERE/earthlight-stream.sh" "$HERE/add-station.sh" "$HERE/status.sh" /opt/earthlight/
ln -sf /opt/earthlight/add-station.sh /usr/local/bin/earthlight-add
ln -sf /opt/earthlight/status.sh /usr/local/bin/earthlight-status
install -m 644 "$HERE/earthlight@.service" /etc/systemd/system/earthlight@.service
systemctl daemon-reload

echo "== firewall: SSH only (streams only go OUT, nothing needs to come in)"
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null

echo "== keep the clock right (the schedule and ISS position depend on it)"
timedatectl set-ntp true || true

echo
echo "Done. Next:  earthlight-add iss https://earthlightradio.com/iss/?stream"
