#!/usr/bin/env bash
# Earthlight: the local voice for the hourly spoken update (engine/voice.js asks http://127.0.0.1:5005/tts).
# Piper (offline text to speech) in its own Python environment, the LibriTTS voice (CC BY 4.0, from the Piper
# project's GitHub release), a service on 127.0.0.1 only, and the Chrome policy that lets earthlightradio.com reach it.
# Run as root: bash voice-setup.sh   (setup.sh runs it; safe to run again). Without it the streams still run:
# the update is shown on screen, unspoken.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root"; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
V=/opt/earthlight/voice
apt-get install -y -q python3-venv >/dev/null
install -d -m 755 "$V"
[[ -x "$V/env/bin/python" ]] || python3 -m venv "$V/env"
"$V/env/bin/pip" install -q --upgrade pip >/dev/null
"$V/env/bin/pip" install -q "piper-tts>=1.3,<2"
if [[ ! -f "$V/en-us-libritts-high.onnx" ]]; then
  curl -fsSL -o /tmp/voice.tgz https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-us-libritts-high.tar.gz
  tar -xzf /tmp/voice.tgz -C "$V" && rm -f /tmp/voice.tgz
fi
install -m 755 "$HERE/tts.py" "$V/tts.py"
cat > /etc/systemd/system/earthlight-tts.service <<UNIT
[Unit]
Description=Earthlight local voice (Piper) for the hourly spoken update
After=network.target
[Service]
User=earthlight
ExecStart=$V/env/bin/python $V/tts.py --model $V/en-us-libritts-high.onnx --speaker \${EARTHLIGHT_SPEAKER:-20}
Environment=EARTHLIGHT_SPEAKER=20
Restart=always
RestartSec=5
Nice=5
[Install]
WantedBy=multi-user.target
UNIT
# Chrome asks before a public site talks to this computer ("local network access"); a kiosk can't answer, so allow it here.
install -d -m 755 /etc/opt/chrome/policies/managed
cat > /etc/opt/chrome/policies/managed/earthlight-voice.json <<'JSON'
{ "LocalNetworkAccessAllowedForUrls": ["https://earthlightradio.com", "https://www.earthlightradio.com"],
  "InsecurePrivateNetworkRequestsAllowedForUrls": ["https://earthlightradio.com", "https://www.earthlightradio.com"] }
JSON
systemctl daemon-reload
systemctl enable --now earthlight-tts >/dev/null
systemctl restart earthlight-tts
for i in $(seq 1 20); do curl -fs http://127.0.0.1:5005/health >/dev/null && break; sleep 1; done
curl -fs -o /tmp/voice-test.wav "http://127.0.0.1:5005/tts?text=Earthlight%20voice%20check" && echo "voice: ok ($(stat -c %s /tmp/voice-test.wav) bytes)" || echo "voice: not answering (journalctl -u earthlight-tts)"
