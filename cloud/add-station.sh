#!/usr/bin/env bash
# Add (or update) one station and start streaming it.
#   earthlight-add <name> <station-url>        e.g.  earthlight-add iss https://earthlightradio.com/iss/?stream
# Asks for the YouTube stream key. Paste it when asked: it is not shown on
# screen, and it is saved only in /etc/earthlight/<name>.env (root-only).
# Leave the key empty to make a 2-minute test recording instead of streaming.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root (sudo earthlight-add ...)"; exit 1; }
NAME="${1:?usage: earthlight-add <name> <url>}"; URL="${2:?usage: earthlight-add <name> <url>}"
[[ "$NAME" =~ ^[a-z0-9-]+$ ]] || { echo "Name: lowercase letters, numbers, dashes"; exit 1; }
ENV="/etc/earthlight/$NAME.env"
# A list of pages ("/wild/ /sun/ /moon/") makes a rotating slot: one page per 12 hours.
ROT=""
if [[ "$URL" == "rot" ]]; then URL="https://earthlightradio.com/?stream"   # rotating slot: page list from engine/rotation.json
elif [[ "$URL" =~ ^/ ]]; then
  for p in $URL; do [[ "$p" =~ ^/[a-z0-9-]+/$ ]] || { echo "Rotation pages look like /wild/ (got '$p')"; exit 1; }; done
  ROT="$URL"; set -- $URL; URL="https://earthlightradio.com$1?stream"
fi
[[ "$NAME" == "event" ]] && echo "The event slot takes over rotating slot 2 during events, so paste the SAME key you used for rotation2."

# Give each station its own virtual screen number (99, 100, 101, ...)
if [[ -f "$ENV" ]] && grep -q '^DISPLAY_NUM=' "$ENV"; then NUM=$(grep '^DISPLAY_NUM=' "$ENV" | cut -d= -f2)
else NUM=99; while grep -qs "^DISPLAY_NUM=$NUM\$" /etc/earthlight/*.env; do NUM=$((NUM+1)); done; fi

read -rsp "Paste the YouTube stream key for '$NAME' (hidden; Enter alone = test recording only): " KEY; echo
umask 077
cat > "$ENV" <<CONF
# Earthlight station "$NAME"
STATION_URL="$URL"
DISPLAY_NUM=$NUM
WIDTH=${WIDTH:-1280}
HEIGHT=${HEIGHT:-720}
FPS=${FPS:-30}
VIDEO_KBPS=${VIDEO_KBPS:-3000}
PRESET=${PRESET:-veryfast}
RTMP_URL=rtmps://a.rtmps.youtube.com:443/live2
STREAM_KEY=$KEY
ROTATION="$ROT"
CONF
chmod 600 "$ENV"

if [[ -z "$KEY" ]]; then
  echo "No key: recording a 2-minute test to /var/lib/earthlight/$NAME-test.flv ..."
  install -o earthlight -g earthlight -m 600 "$ENV" "/var/lib/earthlight/$NAME-test.env"   # no key in it
  sudo -u earthlight env ENV_FILE="/var/lib/earthlight/$NAME-test.env" OUTPUT="/var/lib/earthlight/$NAME-test.flv" \
    timeout ${TEST_SECS:-150} /opt/earthlight/earthlight-stream.sh "$NAME" || true
  rm -f "/var/lib/earthlight/$NAME-test.env"
  ls -lh "/var/lib/earthlight/$NAME-test.flv" 2>/dev/null && echo "Copy it to your computer to check:  scp root@SERVER:/var/lib/earthlight/$NAME-test.flv ."
  exit 0
fi
if [ "$NAME" = "event" ]; then
  # The event slot only runs during scheduled events: the content service starts and stops it.
  systemctl disable "earthlight@event" >/dev/null 2>&1 || true
  echo "Event slot saved. It stays off until a scheduled event (eclipse, meteor shower, launch, holiday) starts."
  exit 0
fi
systemctl enable "earthlight@$NAME" >/dev/null
systemctl restart "earthlight@$NAME"
echo "Station '$NAME' is starting. In about 20 seconds YouTube Studio should show it as receiving."
echo "Check it with:  earthlight-status"
