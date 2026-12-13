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
SUDO
# Lineup of 12/12 has no rotating slots or event takeover: remove those units if an older setup left them.
install -m 644 "$HERE/../engine/rotation.json" /opt/earthlight/rotation.json   # still read by the on-screen schedule code
systemctl disable --now earthlight-rotate.timer >/dev/null 2>&1 || true
rm -f /etc/systemd/system/earthlight-rotate.timer /etc/systemd/system/earthlight-rotate.service
rm -rf /etc/systemd/system/earthlight@event.service.d
# Calendar takeovers: a slot shows an event page during its window (Christmas Eve, New Year on the sky slot).
install -m 644 "$HERE/../events/lineup.json" "$HERE/../events/calendar.json" /opt/earthlight/
install -m 755 "$HERE/takeover.py" /opt/earthlight/takeover.py
cat > /etc/systemd/system/earthlight-takeover.service <<'UNIT'
[Unit]
Description=Earthlight: switch slots to and from calendar takeover pages
[Service]
Type=oneshot
ExecStart=/opt/earthlight/takeover.py check
UNIT
cat > /etc/systemd/system/earthlight-takeover.timer <<'UNIT'
[Unit]
Description=Earthlight: check calendar takeovers every minute
[Timer]
OnCalendar=*-*-* *:*:10
[Install]
WantedBy=timers.target
UNIT
chmod 440 /etc/sudoers.d/earthlight-content && visudo -cf /etc/sudoers.d/earthlight-content >/dev/null
systemctl daemon-reload
systemctl enable --now earthlight-content >/dev/null
systemctl enable --now earthlight-takeover.timer >/dev/null
systemctl restart earthlight-content

echo "== voice for the hourly spoken update (Piper, local only)"
bash "$HERE/voice-setup.sh" || echo "voice setup failed: the streams still run; the hourly update is shown without being spoken"

echo "== NASA fireball detections for the Launch & Sky page (local only, http://127.0.0.1:5006/fireballs.json)"
install -D -m 755 "$HERE/fireballs.py" /opt/earthlight/fireballs.py
cat > /etc/systemd/system/earthlight-fireballs.service <<UNIT
[Unit]
Description=Earthlight NASA fireball feed (local JSON for the sky page)
After=network-online.target
[Service]
User=nobody
ExecStart=/usr/bin/python3 /opt/earthlight/fireballs.py --port 5006
Restart=always
RestartSec=30
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now earthlight-fireballs >/dev/null
systemctl restart earthlight-fireballs

echo "== firewall: SSH only (streams only go OUT, nothing needs to come in)"
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null

echo "== keep the clock right (the schedule and ISS position depend on it)"
timedatectl set-ntp true || true

echo
echo "Done. Next, one per stream (see the lineup in cloud/README.md), e.g.:  earthlight-add night https://earthlightradio.com/night/?stream"
echo "Content pipeline: earthlight-content status   (review mode until go-live; see content/README.md)"
