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
  fonts-noto-core fonts-noto-color-emoji fonts-dejavu-core python3 curl ca-certificates ufw htop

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

echo "== content pipeline (titles, restarts, clips, Shorts, long videos): starts in review mode, sends nothing"
rm -rf /opt/earthlight/content && cp -r "$HERE/../content" /opt/earthlight/content
install -m 755 "$HERE/earthlight-content" /usr/local/bin/earthlight-content
install -m 644 "$HERE/earthlight-content.service" /etc/systemd/system/earthlight-content.service
chmod 711 /etc/earthlight                     # the earthlight user may open named files here; stream keys stay root-only (600)
[[ -f /etc/earthlight/content.json ]] || echo '{"mode": "review", "uploads": "hold"}' > /etc/earthlight/content.json
chmod 644 /etc/earthlight/content.json
install -d -o earthlight -g earthlight -m 700 /etc/earthlight/youtube      # YouTube sign-in token, earthlight user only
install -d -o earthlight -g earthlight -m 755 /var/lib/earthlight/rec /var/lib/earthlight/content
# the content service may restart a station (for the 12-hour restart) and nothing else
cat > /etc/sudoers.d/earthlight-content <<'SUDO'
earthlight ALL=(root) NOPASSWD: /usr/bin/systemctl restart earthlight@*
earthlight ALL=(root) NOPASSWD: /usr/bin/systemctl start earthlight@event
earthlight ALL=(root) NOPASSWD: /usr/bin/systemctl stop earthlight@event
SUDO
# Rotating slots switch page exactly at 00:00 and 12:00 UTC (try-restart: only slots that are running,
# so a rotation2 paused for an event stays paused).
install -m 644 "$HERE/../engine/rotation.json" /opt/earthlight/rotation.json
cat > /etc/systemd/system/earthlight-rotate.service <<'UNIT'
[Unit]
Description=Earthlight: switch rotating slots to the next page
[Service]
Type=oneshot
ExecStart=/usr/bin/systemctl try-restart earthlight@rotation1.service earthlight@rotation2.service
UNIT
cat > /etc/systemd/system/earthlight-rotate.timer <<'UNIT'
[Unit]
Description=Earthlight: rotating slots change at 00:00 and 12:00 UTC
[Timer]
OnCalendar=*-*-* 00,12:00:05 UTC
Persistent=false
[Install]
WantedBy=timers.target
UNIT
# An event takes over rotating slot 2 (same YouTube key) and gives it back when the event ends.
install -d /etc/systemd/system/earthlight@event.service.d
cat > /etc/systemd/system/earthlight@event.service.d/takeover.conf <<'UNIT'
[Unit]
Conflicts=earthlight@rotation2.service
[Service]
ExecStopPost=+/bin/sh -c 'systemctl is-enabled -q earthlight@rotation2 && systemctl start --no-block earthlight@rotation2 || true'
UNIT
chmod 440 /etc/sudoers.d/earthlight-content && visudo -cf /etc/sudoers.d/earthlight-content >/dev/null
systemctl daemon-reload
systemctl enable --now earthlight-content >/dev/null
systemctl enable --now earthlight-rotate.timer >/dev/null
systemctl restart earthlight-content

echo "== firewall: SSH only (streams only go OUT, nothing needs to come in)"
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null

echo "== keep the clock right (the schedule and ISS position depend on it)"
timedatectl set-ntp true || true

echo
echo "Done. Next:  earthlight-add iss https://earthlightradio.com/iss/?stream"
echo "Rotating slots: earthlight-add rotation1 rot   and   earthlight-add rotation2 rot   (pages come from engine/rotation.json)"
echo "Content pipeline: earthlight-content status   (review mode until go-live; see content/README.md)"
